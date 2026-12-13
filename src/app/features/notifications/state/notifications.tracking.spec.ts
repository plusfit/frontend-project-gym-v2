import { HttpErrorResponse } from "@angular/common/http";
import { TestBed } from "@angular/core/testing";
import { SnackBarService } from "@core/services/snackbar.service";
import { NgxsModule, Store } from "@ngxs/store";
import { of, throwError } from "rxjs";
import { NotificationReason, NotificationStatus } from "../enums/notifications.enum";
import { NotificationData } from "../interface/notifications.interface";
import { NotificationService } from "../services/notification.service";
import {
  GetClientLastContact,
  GetNotifications,
  MarkNotificationSent,
  UndoNotificationSent,
} from "./notifications.actions";
import { NotificationsState } from "./notifications.state";

describe("NotificationsState manual WhatsApp tracking", () => {
  let store: Store;
  let service: jasmine.SpyObj<NotificationService>;
  let snackbar: jasmine.SpyObj<SnackBarService>;

  const LAST_CONTACT = {
    sentAt: "2026-12-10T10:00:00.000Z",
    reason: NotificationReason.BIRTHDAY,
    sentByName: "Luis",
  };

  function notification(overrides: Partial<NotificationData> = {}): NotificationData {
    return {
      _id: "n1",
      clientId: { _id: "c1", name: "Ana", email: "ana@test.com" },
      name: "Ana",
      reason: NotificationReason.INACTIVITY,
      phone: "099123456",
      status: NotificationStatus.PENDING,
      createdAt: "2026-12-13T10:00:00.000Z",
      updatedAt: "2026-12-13T10:00:00.000Z",
      clientLastContact: LAST_CONTACT,
      ...overrides,
    } as NotificationData;
  }

  beforeEach(() => {
    service = jasmine.createSpyObj("NotificationService", [
      "getNotificationsByFilters",
      "markSent",
      "undoSent",
      "getClientLastContact",
    ]);
    snackbar = jasmine.createSpyObj("SnackBarService", ["showError", "showSuccess"]);

    TestBed.configureTestingModule({
      imports: [NgxsModule.forRoot([NotificationsState])],
      providers: [
        { provide: NotificationService, useValue: service },
        { provide: SnackBarService, useValue: snackbar },
      ],
    });

    store = TestBed.inject(Store);
  });

  function loadQueue(items: NotificationData[], summary = { total: 2, sent: 0, pending: 2 }) {
    service.getNotificationsByFilters.and.returnValue(
      of({ data: { data: items, total: items.length, page: 1, limit: 10, summary } }),
    );
    store.dispatch(new GetNotifications({ page: 1, pageSize: 10 }));
  }

  it("requests the list with the full filter payload and stores the summary", () => {
    const payload = {
      page: 1,
      pageSize: 10,
      status: NotificationStatus.PENDING,
      sentBy: "u1",
      from: "a",
      to: "b",
    } as const;
    service.getNotificationsByFilters.and.returnValue(
      of({
        data: {
          data: [],
          total: 0,
          page: 1,
          limit: 10,
          summary: { total: 5, sent: 3, pending: 2 },
        },
      }),
    );

    store.dispatch(new GetNotifications(payload));

    expect(service.getNotificationsByFilters).toHaveBeenCalledWith(payload);
    expect(store.selectSnapshot(NotificationsState.getSummary)).toEqual({
      total: 5,
      sent: 3,
      pending: 2,
    });
  });

  it("mark-sent replaces the item and moves one from pending to sent", () => {
    loadQueue([notification(), notification({ _id: "n2" })]);
    service.markSent.and.returnValue(
      of(
        notification({
          status: NotificationStatus.COMPLETED,
          sentAt: "2026-12-13T12:00:00.000Z",
          sentBy: { id: "u1", name: "Luis" },
          clientId: "c1" as never,
          clientLastContact: undefined,
        }),
      ),
    );

    store.dispatch(new MarkNotificationSent("n1"));

    const [updated, untouched] = store.selectSnapshot(NotificationsState.getNotifications);
    expect(service.markSent).toHaveBeenCalledWith("n1");
    expect(updated.status).toBe(NotificationStatus.COMPLETED);
    expect(updated.sentBy).toEqual({ id: "u1", name: "Luis" });
    expect(updated.clientId).toEqual({ _id: "c1", name: "Ana", email: "ana@test.com" });
    expect(updated.clientLastContact).toEqual(LAST_CONTACT);
    expect(untouched.status).toBe(NotificationStatus.PENDING);
    expect(store.selectSnapshot(NotificationsState.getSummary)).toEqual({
      total: 2,
      sent: 1,
      pending: 1,
    });
  });

  it("mark-sent on an already sent item (idempotent backend) keeps the summary", () => {
    const sent = notification({
      status: NotificationStatus.COMPLETED,
      sentAt: "2026-12-13T12:00:00.000Z",
    });
    loadQueue([sent], { total: 1, sent: 1, pending: 0 });
    service.markSent.and.returnValue(of(sent));

    store.dispatch(new MarkNotificationSent("n1"));

    expect(store.selectSnapshot(NotificationsState.getSummary)).toEqual({
      total: 1,
      sent: 1,
      pending: 0,
    });
  });

  it("mark-sent failure leaves the item pending and tells the staff", () => {
    loadQueue([notification()]);
    service.markSent.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));

    store.dispatch(new MarkNotificationSent("n1")).subscribe({ error: () => undefined });

    expect(store.selectSnapshot(NotificationsState.getNotifications)[0].status).toBe(
      NotificationStatus.PENDING,
    );
    expect(snackbar.showError).toHaveBeenCalled();
  });

  it("undo-sent reverts the item to pending and the summary back", () => {
    loadQueue(
      [
        notification({
          status: NotificationStatus.COMPLETED,
          sentAt: "2026-12-13T12:00:00.000Z",
          sentBy: { id: "u1", name: "Luis" },
        }),
      ],
      { total: 1, sent: 1, pending: 0 },
    );
    service.undoSent.and.returnValue(of(notification({ sentAt: null, sentBy: null })));

    store.dispatch(new UndoNotificationSent("n1"));

    const [item] = store.selectSnapshot(NotificationsState.getNotifications);
    expect(item.status).toBe(NotificationStatus.PENDING);
    expect(item.sentAt).toBeNull();
    expect(item.sentBy).toBeNull();
    expect(store.selectSnapshot(NotificationsState.getSummary)).toEqual({
      total: 1,
      sent: 0,
      pending: 1,
    });
  });

  it("undo-sent 409 keeps the send, hides the undo and does not error", () => {
    loadQueue(
      [notification({ status: NotificationStatus.COMPLETED, sentAt: "2026-12-13T12:00:00.000Z" })],
      {
        total: 1,
        sent: 1,
        pending: 0,
      },
    );
    service.undoSent.and.returnValue(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { message: "Undo window expired" } }),
      ),
    );
    let errored = false;

    store.dispatch(new UndoNotificationSent("n1")).subscribe({
      error: () => {
        errored = true;
      },
    });

    expect(errored).toBeFalse();
    expect(store.selectSnapshot(NotificationsState.getUndoExpiredIds)).toEqual(["n1"]);
    expect(store.selectSnapshot(NotificationsState.getNotifications)[0].status).toBe(
      NotificationStatus.COMPLETED,
    );
    expect(snackbar.showError).toHaveBeenCalledWith(
      "No se puede deshacer",
      "Pasaron más de 10 minutos desde el envío.",
    );
  });

  it("loads the client's last contact", () => {
    service.getClientLastContact.and.returnValue(of(LAST_CONTACT));

    store.dispatch(new GetClientLastContact("c1"));

    expect(service.getClientLastContact).toHaveBeenCalledWith("c1");
    expect(store.selectSnapshot(NotificationsState.getClientLastContact)).toEqual(LAST_CONTACT);
    expect(store.selectSnapshot(NotificationsState.isClientLastContactLoading)).toBeFalse();
  });

  it("degrades to no last contact when the request fails", () => {
    service.getClientLastContact.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 500 })),
    );

    store.dispatch(new GetClientLastContact("c1"));

    expect(store.selectSnapshot(NotificationsState.getClientLastContact)).toBeNull();
    expect(store.selectSnapshot(NotificationsState.isClientLastContactLoading)).toBeFalse();
  });
});
