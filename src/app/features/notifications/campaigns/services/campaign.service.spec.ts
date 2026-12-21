import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "../../../../../environments/environment";
import { CampaignService } from "./campaign.service";

describe("CampaignService", () => {
  let service: CampaignService;
  let http: HttpTestingController;
  const base = `${environment.api}/notification-campaigns`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CampaignService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("lists with only the filters that have a value and reads items", () => {
    let result: unknown;
    service
      .list({ status: "open", reason: "", source: "automatic", from: "2026-12-01T03:00:00.000Z" })
      .subscribe((items) => {
        result = items;
      });

    const req = http.expectOne((request) => request.url === base);
    expect(req.request.method).toBe("GET");
    expect(req.request.params.get("status")).toBe("open");
    expect(req.request.params.get("source")).toBe("automatic");
    expect(req.request.params.get("from")).toBe("2026-12-01T03:00:00.000Z");
    expect(req.request.params.has("reason")).toBeFalse();
    expect(req.request.params.has("to")).toBeFalse();
    req.flush({ items: [{ id: "c1" }] });

    expect(result).toEqual([{ id: "c1" }]);
  });

  it("unwraps the { success, data } envelope", () => {
    let result: unknown;
    service.list().subscribe((items) => {
      result = items;
    });
    http.expectOne(base).flush({ success: true, data: { items: [{ id: "c2" }] } });
    expect(result).toEqual([{ id: "c2" }]);
  });

  it("creates with filters and returns campaign and skipped", () => {
    let result: unknown;
    const filters = { searchQ: "", withoutPlan: false, disabled: false, overdue: true };
    service
      .create({
        title: "Pagos",
        reason: "overdue_payment",
        messageTemplate: "Hola {nombre}",
        filters,
      })
      .subscribe((response) => {
        result = response;
      });

    const req = http.expectOne(base);
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({
      title: "Pagos",
      reason: "overdue_payment",
      messageTemplate: "Hola {nombre}",
      filters,
    });
    req.flush({ campaign: { id: "c1" }, skipped: [{ clientId: "x", reason: "no_phone" }] });

    expect(result).toEqual({
      campaign: { id: "c1" },
      skipped: [{ clientId: "x", reason: "no_phone" }],
    } as never);
  });

  it("gets a detail by id", () => {
    service.get("c1").subscribe();
    const req = http.expectOne(`${base}/c1`);
    expect(req.request.method).toBe("GET");
    req.flush({ campaign: { id: "c1" }, recipients: [] });
  });

  it("posts client ids to add recipients", () => {
    service.addRecipients("c1", ["a", "b"]).subscribe();
    const req = http.expectOne(`${base}/c1/recipients`);
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({ clientIds: ["a", "b"] });
    req.flush({ campaign: { id: "c1" }, recipients: [] });
  });

  it("hits every recipient and campaign action endpoint with POST", () => {
    service.markSent("c1", "r1").subscribe();
    service.undoSent("c1", "r1").subscribe();
    service.removeRecipient("c1", "r1").subscribe();
    service.restoreRecipient("c1", "r1").subscribe();
    service.close("c1").subscribe();
    service.reopen("c1").subscribe();

    for (const path of [
      "recipients/r1/mark-sent",
      "recipients/r1/undo-sent",
      "recipients/r1/remove",
      "recipients/r1/restore",
      "close",
      "reopen",
    ]) {
      const req = http.expectOne(`${base}/c1/${path}`);
      expect(req.request.method).toBe("POST");
      req.flush({});
    }
  });
});
