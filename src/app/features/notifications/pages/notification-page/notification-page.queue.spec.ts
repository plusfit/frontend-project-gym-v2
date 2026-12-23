import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { Router } from "@angular/router";
import { SnackBarService } from "@core/services/snackbar.service";
import { Actions, Store } from "@ngxs/store";
import { BehaviorSubject, EMPTY, of } from "rxjs";
import { NotificationReason, NotificationStatus } from "../../enums/notifications.enum";
import { NotificationData, NotificationSummary } from "../../interface/notifications.interface";
import {
  GetNotifications,
  MarkNotificationSent,
  UndoNotificationSent,
} from "../../state/notifications.actions";
import { NotificationsState } from "../../state/notifications.state";
import { toDateInputValue } from "../../utils/work-queue.util";
import { NotificationPageComponent } from "./notification-page.component";

/** The work queue that replaces the manual PENDING/COMPLETED toggle. */
describe("NotificationPageComponent work queue", () => {
  let fixture: ComponentFixture<NotificationPageComponent>;
  let component: NotificationPageComponent;
  let store: { select: jasmine.Spy; dispatch: jasmine.Spy };
  let snackbar: jasmine.SpyObj<SnackBarService>;
  let notifications$: BehaviorSubject<NotificationData[]>;
  let summary$: BehaviorSubject<NotificationSummary | null>;
  let undoExpired$: BehaviorSubject<string[]>;

  function item(overrides: Partial<NotificationData> = {}): NotificationData {
    return {
      _id: "n1",
      clientId: { _id: "c1", name: "Ana", email: "ana@test.com" },
      name: "Ana",
      reason: NotificationReason.INACTIVITY,
      phone: "099123456",
      status: NotificationStatus.PENDING,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      clientLastContact: null,
      ...overrides,
    } as NotificationData;
  }

  beforeEach(async () => {
    notifications$ = new BehaviorSubject<NotificationData[]>([]);
    summary$ = new BehaviorSubject<NotificationSummary | null>(null);
    undoExpired$ = new BehaviorSubject<string[]>([]);
    store = {
      select: jasmine.createSpy("select").and.callFake((selector: unknown) => {
        if (selector === NotificationsState.getNotifications) return notifications$;
        if (selector === NotificationsState.getSummary) return summary$;
        if (selector === NotificationsState.getUndoExpiredIds) return undoExpired$;
        if (selector === NotificationsState.isLoading) return of(false);
        if (selector === NotificationsState.getTotal) return of(0);
        return of(null);
      }),
      dispatch: jasmine.createSpy("dispatch").and.returnValue(of(undefined)),
    };
    snackbar = jasmine.createSpyObj("SnackBarService", ["showError", "showSuccess"]);

    await TestBed.configureTestingModule({
      imports: [NotificationPageComponent, NoopAnimationsModule],
      providers: [
        { provide: Store, useValue: store },
        { provide: Actions, useValue: EMPTY },
        { provide: Router, useValue: jasmine.createSpyObj("Router", ["navigate"]) },
        { provide: MatDialog, useValue: jasmine.createSpyObj("MatDialog", ["open"]) },
        { provide: SnackBarService, useValue: snackbar },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(NotificationPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  function render(items: NotificationData[], summary: NotificationSummary | null = null) {
    notifications$.next(items);
    summary$.next(summary);
    fixture.detectChanges();
  }

  function query(testId: string): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${testId}"]`));
  }

  function lastDispatched<T>(type: new (...args: any[]) => T): T | undefined {
    return store.dispatch.calls
      .allArgs()
      .map(([action]) => action)
      .reverse()
      .find((action) => action instanceof type);
  }

  it("loads today's queue by default", () => {
    const action = lastDispatched(GetNotifications)!;
    const today = toDateInputValue(new Date());

    expect(action.payload.page).toBe(1);
    expect(action.payload.from).toBe(new Date(`${today}T00:00:00`).toISOString());
    expect(action.payload.to).toBe(new Date(`${today}T23:59:59.999`).toISOString());
    expect(action.payload.status).toBe("");
    expect(query("queue-title")[0].textContent).toContain("Pendientes de hoy");
  });

  it("shows the 'X de Y enviados' counter from the summary", () => {
    render([item()], { total: 8, sent: 3, pending: 5 });

    expect(query("queue-counter")[0].textContent?.trim()).toBe("3 de 8 enviados");
  });

  it("groups items by reason", () => {
    render([
      item({ _id: "a", reason: NotificationReason.BIRTHDAY }),
      item({ _id: "b", reason: NotificationReason.FIRST_TIME }),
      item({ _id: "c", reason: NotificationReason.BIRTHDAY }),
    ]);

    const groups = query("queue-group");
    expect(groups.length).toBe(2);
    expect(groups[0].getAttribute("aria-label")).toBe("Primera vez");
    expect(groups[1].querySelectorAll('[data-testid="queue-item"]').length).toBe(2);
  });

  it("Enviar opens wa.me with the prepared text and marks it sent", () => {
    const open = spyOn(window, "open");
    render([item()]);

    query("send-button")[0].click();

    expect(open).toHaveBeenCalledWith(
      jasmine.stringMatching(/^https:\/\/wa\.me\/598099123456\?text=/),
      "_blank",
    );
    const action = lastDispatched(MarkNotificationSent)!;
    expect(action.id).toBe("n1");
    expect(component.activeId).toBe("n1");
  });

  it("Enviar without a phone does not open WhatsApp nor mark it", () => {
    const open = spyOn(window, "open");
    render([item({ phone: "" })]);

    query("send-button")[0].click();

    expect(open).not.toHaveBeenCalled();
    expect(lastDispatched(MarkNotificationSent)).toBeUndefined();
    expect(snackbar.showError).toHaveBeenCalled();
  });

  it("shows Deshacer only within 10 minutes and dispatches undo-sent", () => {
    const recent = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const old = new Date(Date.now() - 11 * 60 * 1000).toISOString();
    render([
      item({ _id: "recent", status: NotificationStatus.COMPLETED, sentAt: recent }),
      item({ _id: "old", status: NotificationStatus.COMPLETED, sentAt: old }),
    ]);

    const undoButtons = query("undo-button");
    expect(undoButtons.length).toBe(1);

    undoButtons[0].click();
    expect(lastDispatched(UndoNotificationSent)!.id).toBe("recent");
  });

  it("hides Deshacer once the backend answered 409", () => {
    const recent = new Date(Date.now() - 60 * 1000).toISOString();
    render([item({ _id: "n1", status: NotificationStatus.COMPLETED, sentAt: recent })]);
    expect(query("undo-button").length).toBe(1);

    undoExpired$.next(["n1"]);
    fixture.detectChanges();

    expect(query("undo-button").length).toBe(0);
  });

  it("Siguiente jumps to the next pending item", () => {
    render([
      item({ _id: "a", reason: NotificationReason.FIRST_TIME }),
      item({
        _id: "b",
        reason: NotificationReason.FIRST_TIME,
        status: NotificationStatus.COMPLETED,
        sentAt: new Date().toISOString(),
      }),
      item({ _id: "c", reason: NotificationReason.INACTIVITY }),
    ]);

    query("next-button")[0].click();
    expect(component.activeId).toBe("a");

    query("next-button")[0].click();
    expect(component.activeId).toBe("c");
  });

  it("warns about a duplicate when the client was contacted in the last 7 days", () => {
    const sentAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    render([
      item({
        _id: "dup",
        clientLastContact: {
          sentAt: sentAt.toISOString(),
          reason: NotificationReason.BIRTHDAY,
          sentByName: "Luis",
        },
      }),
      item({
        _id: "old",
        clientLastContact: {
          sentAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
          reason: NotificationReason.BIRTHDAY,
          sentByName: "Luis",
        },
      }),
    ]);

    const warnings = query("recent-contact-warning");
    expect(warnings.length).toBe(1);
    expect(warnings[0].textContent).toContain("Cumpleaños");
    expect(warnings[0].textContent).toContain("Luis");
    const pad = (n: number) => `${n}`.padStart(2, "0");
    expect(warnings[0].textContent).toContain(
      `${pad(sentAt.getDate())}/${pad(sentAt.getMonth() + 1)}/${sentAt.getFullYear()}`,
    );
  });

  it("sends status, reason, staff and date range filters and restarts at page 1", () => {
    component.filtersForm.patchValue({
      status: NotificationStatus.COMPLETED,
      reason: NotificationReason.BIRTHDAY,
      sentBy: "u1",
      from: "2026-12-01",
      to: "2026-12-05",
    });

    const action = lastDispatched(GetNotifications)!;
    expect(action.payload).toEqual(
      jasmine.objectContaining({
        page: 1,
        status: NotificationStatus.COMPLETED,
        reason: NotificationReason.BIRTHDAY,
        sentBy: "u1",
        from: new Date("2026-12-01T00:00:00").toISOString(),
        to: new Date("2026-12-05T23:59:59.999").toISOString(),
      }),
    );
  });

  it("clears the date range to see every pending item", () => {
    component.clearDates();

    const action = lastDispatched(GetNotifications)!;
    expect(action.payload.from).toBeUndefined();
    expect(action.payload.to).toBeUndefined();
  });

  it("offers senders seen in the data as staff filter options", () => {
    render([
      item({
        status: NotificationStatus.COMPLETED,
        sentAt: new Date().toISOString(),
        sentBy: { id: "u1", name: "Luis" },
      }),
    ]);

    expect(component.staffOptions).toContain({ value: "u1", label: "Luis" });
  });
});
