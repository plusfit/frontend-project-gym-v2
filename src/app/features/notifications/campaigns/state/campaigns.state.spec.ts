import { HttpErrorResponse } from "@angular/common/http";
import { TestBed } from "@angular/core/testing";
import { SnackBarService } from "@core/services/snackbar.service";
import { NgxsModule, Store } from "@ngxs/store";
import { of, throwError } from "rxjs";
import { CampaignDetail } from "../interface/campaign.interface";
import { CampaignService } from "../services/campaign.service";
import { campaignFixture, recipientFixture } from "../testing/campaign.fixtures";
import {
  AddCampaignRecipients,
  CloseCampaign,
  CreateCampaign,
  LoadCampaignDetail,
  LoadCampaigns,
  MarkCampaignRecipientSent,
  RemoveCampaignRecipient,
  ReopenCampaign,
  RestoreCampaignRecipient,
  UndoCampaignRecipientSent,
} from "./campaigns.actions";
import { CampaignsState } from "./campaigns.state";

describe("CampaignsState", () => {
  let store: Store;
  let service: jasmine.SpyObj<CampaignService>;
  let snackbar: jasmine.SpyObj<SnackBarService>;

  const detail = (): CampaignDetail => ({
    campaign: campaignFixture(),
    recipients: [recipientFixture(), recipientFixture({ id: "r2", clientId: "cl2", name: "Beto" })],
  });

  beforeEach(() => {
    service = jasmine.createSpyObj("CampaignService", [
      "list",
      "get",
      "create",
      "addRecipients",
      "removeRecipient",
      "restoreRecipient",
      "markSent",
      "undoSent",
      "close",
      "reopen",
    ]);
    snackbar = jasmine.createSpyObj("SnackBarService", ["showError", "showSuccess"]);

    TestBed.configureTestingModule({
      imports: [NgxsModule.forRoot([CampaignsState])],
      providers: [
        { provide: CampaignService, useValue: service },
        { provide: SnackBarService, useValue: snackbar },
      ],
    });
    store = TestBed.inject(Store);
  });

  function loadDetail(): void {
    service.get.and.returnValue(of(detail()));
    service.list.and.returnValue(of([campaignFixture()]));
    store.dispatch(new LoadCampaigns());
    store.dispatch(new LoadCampaignDetail("c1"));
  }

  const recipient = (id: string) =>
    store.selectSnapshot(CampaignsState.detail)!.recipients.find((item) => item.id === id)!;

  it("loads the list with the query, newest first", () => {
    service.list.and.returnValue(
      of([
        campaignFixture({ id: "old", createdAt: "2026-12-01T00:00:00Z" }),
        campaignFixture({ id: "new" }),
      ]),
    );
    store.dispatch(new LoadCampaigns({ status: "open", source: "automatic" }));

    expect(service.list).toHaveBeenCalledWith({ status: "open", source: "automatic" });
    expect(store.selectSnapshot(CampaignsState.items).map((item) => item.id)).toEqual([
      "new",
      "old",
    ]);
    expect(store.selectSnapshot(CampaignsState.listLoading)).toBeFalse();
  });

  it("stores a list error message on failure", () => {
    service.list.and.returnValue(throwError(() => new Error("boom")));
    store.dispatch(new LoadCampaigns()).subscribe({ error: () => undefined });
    expect(store.selectSnapshot(CampaignsState.listError)).toContain("No pudimos cargar");
  });

  it("creates a campaign and keeps the skipped clients", () => {
    const created = campaignFixture({ id: "c9" });
    service.create.and.returnValue(
      of({ campaign: created, skipped: [{ clientId: "x", reason: "no_phone" }] }),
    );

    store.dispatch(
      new CreateCampaign({
        title: "Pagos",
        reason: "overdue_payment",
        messageTemplate: "Hola",
        clientIds: ["x", "y"],
      }),
    );

    expect(store.selectSnapshot(CampaignsState.created)).toEqual(created);
    expect(store.selectSnapshot(CampaignsState.skipped)).toEqual([
      { clientId: "x", reason: "no_phone" },
    ]);
    expect(store.selectSnapshot(CampaignsState.items)[0].id).toBe("c9");
    expect(store.selectSnapshot(CampaignsState.creating)).toBeFalse();
  });

  it("tells how many clients the new notification has", () => {
    const create = (total: number) => {
      const campaign = campaignFixture({ counts: { total, sent: 0, pending: total, removed: 0 } });
      service.create.and.returnValue(of({ campaign, skipped: [] }));
      store.dispatch(
        new CreateCampaign({ title: "Pagos", reason: "other", messageTemplate: "Hola" }),
      );
      return snackbar.showSuccess.calls.mostRecent().args;
    };

    expect(create(6)).toEqual(["Notificación creada con 6 clientes", "Pagos de diciembre"]);
    expect(create(1)).toEqual(["Notificación creada con 1 cliente", "Pagos de diciembre"]);
    expect(create(0)).toEqual(["Notificación creada sin clientes", "Pagos de diciembre"]);
  });

  it("marks a recipient sent and updates the counts of detail and list", () => {
    loadDetail();
    service.markSent.and.returnValue(
      of({
        id: "r1",
        status: "sent",
        sentAt: "2026-12-21T12:00:00Z",
        sentBy: { id: "u1", name: "Luis" },
      }),
    );

    store.dispatch(new MarkCampaignRecipientSent("c1", "r1"));

    expect(service.markSent).toHaveBeenCalledWith("c1", "r1");
    expect(recipient("r1").status).toBe("sent");
    expect(recipient("r1").sentBy?.name).toBe("Luis");
    expect(recipient("r1").waLink).toContain("wa.me");
    expect(store.selectSnapshot(CampaignsState.detail)!.campaign.counts).toEqual({
      total: 2,
      sent: 1,
      pending: 1,
      removed: 0,
    });
    expect(store.selectSnapshot(CampaignsState.items)[0].counts.sent).toBe(1);
    expect(store.selectSnapshot(CampaignsState.busyIds)).toEqual([]);
  });

  it("applies a full detail when a mutation returns one", () => {
    loadDetail();
    const updated = detail();
    updated.recipients[1] = { ...updated.recipients[1], status: "removed" };
    service.removeRecipient.and.returnValue(of(updated));

    store.dispatch(new RemoveCampaignRecipient("c1", "r2"));

    expect(recipient("r2").status).toBe("removed");
    expect(store.selectSnapshot(CampaignsState.detail)!.campaign.counts.removed).toBe(1);
  });

  it("falls back to the expected status when remove/restore return nothing", () => {
    loadDetail();
    service.removeRecipient.and.returnValue(of(null));
    service.restoreRecipient.and.returnValue(of(null));

    store.dispatch(new RemoveCampaignRecipient("c1", "r1"));
    expect(recipient("r1").status).toBe("removed");

    store.dispatch(new RestoreCampaignRecipient("c1", "r1"));
    expect(recipient("r1").status).toBe("pending");
  });

  it("undoes a send back to pending", () => {
    loadDetail();
    service.markSent.and.returnValue(
      of({ id: "r1", status: "sent", sentAt: "2026-12-21T12:00:00Z" }),
    );
    store.dispatch(new MarkCampaignRecipientSent("c1", "r1"));
    service.undoSent.and.returnValue(
      of({ id: "r1", status: "pending", sentAt: null, sentBy: null }),
    );

    store.dispatch(new UndoCampaignRecipientSent("c1", "r1"));

    expect(recipient("r1").status).toBe("pending");
    expect(snackbar.showSuccess).toHaveBeenCalledWith("Envío deshecho", jasmine.any(String));
  });

  it("on 409 keeps the send, hides the undo and explains why", () => {
    loadDetail();
    service.markSent.and.returnValue(
      of({ id: "r1", status: "sent", sentAt: "2026-12-21T12:00:00Z" }),
    );
    store.dispatch(new MarkCampaignRecipientSent("c1", "r1"));
    service.undoSent.and.returnValue(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { message: "Undo window expired" } }),
      ),
    );

    let failed = false;
    store.dispatch(new UndoCampaignRecipientSent("c1", "r1")).subscribe({
      error: () => {
        failed = true;
      },
    });

    expect(failed).toBeFalse();
    expect(recipient("r1").status).toBe("sent");
    expect(store.selectSnapshot(CampaignsState.undoExpiredIds)).toEqual(["r1"]);
    expect(snackbar.showError).toHaveBeenCalledWith(
      "No se puede deshacer",
      "Pasaron más de 10 minutos desde el envío.",
    );
  });

  it("surfaces other undo errors", () => {
    loadDetail();
    service.undoSent.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    let failed = false;
    store.dispatch(new UndoCampaignRecipientSent("c1", "r1")).subscribe({
      error: () => {
        failed = true;
      },
    });
    expect(failed).toBeTrue();
    expect(store.selectSnapshot(CampaignsState.undoExpiredIds)).toEqual([]);
  });

  it("replaces the detail after adding recipients", () => {
    loadDetail();
    const updated = detail();
    updated.recipients.push(recipientFixture({ id: "r3", clientId: "cl3", name: "Caro" }));
    service.addRecipients.and.returnValue(of({ ...updated, skipped: [] }));

    store.dispatch(new AddCampaignRecipients("c1", ["cl3"]));

    expect(service.addRecipients).toHaveBeenCalledWith("c1", ["cl3"]);
    expect(store.selectSnapshot(CampaignsState.detail)!.recipients.length).toBe(3);
    expect(store.selectSnapshot(CampaignsState.items)[0].counts.total).toBe(3);
  });

  it("keeps the clients the backend skipped when adding recipients", () => {
    loadDetail();
    const updated = detail();
    service.addRecipients.and.returnValue(
      of({ ...updated, skipped: [{ clientId: "cl8", name: null, reason: "invalid_phone" }] }),
    );

    store.dispatch(new AddCampaignRecipients("c1", ["cl8"]));

    expect(store.selectSnapshot(CampaignsState.addSkipped)).toEqual([
      { clientId: "cl8", name: null, reason: "invalid_phone" },
    ]);
    expect("skipped" in (store.selectSnapshot(CampaignsState.detail) as object)).toBeFalse();
  });

  it("on 409 removing a sent recipient explains it in Spanish, resyncs and does not fail", () => {
    loadDetail();
    const fresh = detail();
    fresh.recipients[0] = {
      ...fresh.recipients[0],
      status: "sent",
      sentAt: "2026-12-21T12:00:00Z",
    };
    service.get.and.returnValue(of(fresh));
    service.removeRecipient.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: "A sent recipient cannot be removed" },
          }),
      ),
    );

    let failed = false;
    store.dispatch(new RemoveCampaignRecipient("c1", "r1")).subscribe({
      error: () => {
        failed = true;
      },
    });

    expect(failed).toBeFalse();
    expect(snackbar.showError).toHaveBeenCalledWith(
      "No se puede quitar",
      "Ya se le envió el mensaje. Deshacé el envío antes de quitarlo de la lista.",
    );
    expect(service.get).toHaveBeenCalledTimes(2);
    expect(recipient("r1").status).toBe("sent");
    expect(store.selectSnapshot(CampaignsState.busyIds)).toEqual([]);
  });

  it("on 409 marking a removed recipient as sent explains it in Spanish and resyncs", () => {
    loadDetail();
    const fresh = detail();
    fresh.recipients[0] = { ...fresh.recipients[0], status: "removed" };
    service.get.and.returnValue(of(fresh));
    service.markSent.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    let failed = false;
    store.dispatch(new MarkCampaignRecipientSent("c1", "r1")).subscribe({
      error: () => {
        failed = true;
      },
    });

    expect(failed).toBeFalse();
    expect(snackbar.showError).toHaveBeenCalledWith(
      "No se puede registrar el envío",
      "Este cliente fue quitado de la lista. Restauralo para registrar el envío.",
    );
    expect(recipient("r1").status).toBe("removed");
    expect(store.selectSnapshot(CampaignsState.detail)!.campaign.counts.removed).toBe(1);
  });

  it("shows a Spanish message, not the server text, for other errors", () => {
    loadDetail();
    service.removeRecipient.and.returnValue(
      throwError(
        () => new HttpErrorResponse({ status: 500, error: { message: "Internal error" } }),
      ),
    );
    store.dispatch(new RemoveCampaignRecipient("c1", "r1")).subscribe({ error: () => undefined });
    expect(snackbar.showError).toHaveBeenCalledWith("Error", "No se pudo quitar al cliente.");
    expect(recipient("r1").status).toBe("pending");
  });

  describe("when the backend answers 409 Campaign is closed", () => {
    const closedError = () =>
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { message: "Campaign is closed" } }),
      );

    beforeEach(() => {
      loadDetail();
      service.get.and.returnValue(
        of({ ...detail(), campaign: campaignFixture({ status: "closed" }) }),
      );
    });

    function expectClosedHandled(dispatch: () => ReturnType<Store["dispatch"]>): void {
      let failed = false;
      dispatch().subscribe({
        error: () => {
          failed = true;
        },
      });
      expect(failed).toBeFalse();
      expect(snackbar.showError).toHaveBeenCalledWith(
        "Notificación cerrada",
        "La notificación está cerrada. Reabrila para seguir enviando o cambiar destinatarios.",
      );
      expect(store.selectSnapshot(CampaignsState.detail)!.campaign.status).toBe("closed");
      expect(store.selectSnapshot(CampaignsState.busyIds)).toEqual([]);
    }

    it("on mark-sent", () => {
      service.markSent.and.returnValue(closedError());
      expectClosedHandled(() => store.dispatch(new MarkCampaignRecipientSent("c1", "r1")));
      expect(recipient("r1").status).toBe("pending");
    });

    it("on undo, without treating it as an expired window", () => {
      service.undoSent.and.returnValue(closedError());
      expectClosedHandled(() => store.dispatch(new UndoCampaignRecipientSent("c1", "r1")));
      expect(store.selectSnapshot(CampaignsState.undoExpiredIds)).toEqual([]);
    });

    it("on remove", () => {
      service.removeRecipient.and.returnValue(closedError());
      expectClosedHandled(() => store.dispatch(new RemoveCampaignRecipient("c1", "r1")));
    });

    it("on restore", () => {
      service.restoreRecipient.and.returnValue(closedError());
      expectClosedHandled(() => store.dispatch(new RestoreCampaignRecipient("c1", "r1")));
    });

    it("on adding recipients", () => {
      service.addRecipients.and.returnValue(closedError());
      expectClosedHandled(() => store.dispatch(new AddCampaignRecipients("c1", ["cl9"])));
    });
  });

  it("closes and reopens, updating detail and list", () => {
    loadDetail();
    service.close.and.returnValue(of(campaignFixture({ status: "closed" })));
    service.reopen.and.returnValue(of(null));

    store.dispatch(new CloseCampaign("c1"));
    expect(store.selectSnapshot(CampaignsState.detail)!.campaign.status).toBe("closed");
    expect(store.selectSnapshot(CampaignsState.items)[0].status).toBe("closed");

    store.dispatch(new ReopenCampaign("c1"));
    expect(store.selectSnapshot(CampaignsState.detail)!.campaign.status).toBe("open");
    expect(store.selectSnapshot(CampaignsState.items)[0].status).toBe("open");
  });
});
