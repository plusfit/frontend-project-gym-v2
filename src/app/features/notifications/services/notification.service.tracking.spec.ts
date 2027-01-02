import { SECONDARY_REQUEST } from "@core/interceptors/secondary-request";
import { HttpClientTestingModule, HttpTestingController } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "../../../../environments/environment";
import { NotificationReason, NotificationStatus } from "../enums/notifications.enum";
import { NotificationService } from "./notification.service";

/** Manual WhatsApp tracking endpoints from the backend contract. */
describe("NotificationService tracking", () => {
  let service: NotificationService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [NotificationService],
    });
    service = TestBed.inject(NotificationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe("getNotificationsByFilters", () => {
    it("sends every filter the contract defines", () => {
      service
        .getNotificationsByFilters({
          page: 2,
          pageSize: 20,
          searchQ: "ana",
          status: NotificationStatus.COMPLETED,
          reason: NotificationReason.BIRTHDAY,
          sentBy: "user-1",
          from: "2026-12-01T03:00:00.000Z",
          to: "2026-12-14T02:59:59.999Z",
        })
        .subscribe();

      const request = http.expectOne((req) => req.url === `${environment.api}/notifications`);
      const params = request.request.params;
      expect(request.request.method).toBe("GET");
      expect(params.get("page")).toBe("2");
      expect(params.get("limit")).toBe("20");
      expect(params.get("searchQ")).toBe("ana");
      expect(params.get("status")).toBe("COMPLETED");
      expect(params.get("reason")).toBe("Cumpleaños");
      expect(params.get("sentBy")).toBe("user-1");
      expect(params.get("from")).toBe("2026-12-01T03:00:00.000Z");
      expect(params.get("to")).toBe("2026-12-14T02:59:59.999Z");
      request.flush({});
    });

    it("omits empty filters, as before", () => {
      service
        .getNotificationsByFilters({ page: 1, pageSize: 10, searchQ: "", status: "" })
        .subscribe();

      const request = http.expectOne((req) => req.url === `${environment.api}/notifications`);
      expect(request.request.params.keys().sort()).toEqual(["limit", "page"]);
      request.flush({});
    });
  });

  it("posts mark-sent and unwraps the updated notification", () => {
    let result: any;
    service.markSent("n1").subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(`${environment.api}/notifications/n1/mark-sent`);
    expect(request.request.method).toBe("POST");
    request.flush({ success: true, data: { _id: "n1", status: "COMPLETED" } });

    expect(result).toEqual({ _id: "n1", status: "COMPLETED" });
  });

  it("posts undo-sent and accepts a bare notification body", () => {
    let result: any;
    service.undoSent("n1").subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(`${environment.api}/notifications/n1/undo-sent`);
    expect(request.request.method).toBe("POST");
    request.flush({ _id: "n1", status: "PENDING" });

    expect(result).toEqual({ _id: "n1", status: "PENDING" });
  });

  it("propagates the 409 when the undo window expired", () => {
    let status = 0;
    service.undoSent("n1").subscribe({
      error: (error) => {
        status = error.status;
      },
    });

    http
      .expectOne(`${environment.api}/notifications/n1/undo-sent`)
      .flush({ message: "Undo window expired" }, { status: 409, statusText: "Conflict" });

    expect(status).toBe(409);
  });

  it("gets the client's last contact", () => {
    let result: any;
    service.getClientLastContact("c1").subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(`${environment.api}/clients/c1/last-contact`);
    expect(request.request.method).toBe("GET");
    expect(request.request.context.get(SECONDARY_REQUEST)).toBeTrue();
    request.flush({
      success: true,
      data: { sentAt: "2026-12-10T10:00:00.000Z", reason: "Inactividad", sentByName: "Luis" },
    });

    expect(result).toEqual({
      sentAt: "2026-12-10T10:00:00.000Z",
      reason: "Inactividad",
      sentByName: "Luis",
    });
  });

  it("maps a client without contacts to null", () => {
    let result: any = "unset";
    service.getClientLastContact("c1").subscribe((value) => {
      result = value;
    });

    http.expectOne(`${environment.api}/clients/c1/last-contact`).flush(null);

    expect(result).toBeNull();
  });
});
