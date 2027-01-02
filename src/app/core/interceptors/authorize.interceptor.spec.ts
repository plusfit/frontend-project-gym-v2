import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { EClientRole } from "@core/enums/client-role.enum";
import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import {
  ADMIN_ACCESS_DENIED_MESSAGE,
  ADMIN_ACCESS_DENIED_TITLE,
  SECTION_ACCESS_DENIED_MESSAGE,
  SECTION_ACCESS_DENIED_TITLE,
  isAdminAccessDeniedError,
} from "@core/utilities/jwt-role.helper";
import { AuthService } from "@features/auth/services/auth.service";
import { AuthState } from "@features/auth/state/auth.state";
import { NgxsModule, Store } from "@ngxs/store";
import { throwError } from "rxjs";
import { authorizeInterceptor } from "./authorize.interceptor";
import { errorInterceptor } from "./error.interceptor";
import { secondaryRequest } from "./secondary-request";
import { tokenInterceptor } from "./token.interceptor";

function createTestJwt(payload: Record<string, unknown>, expiresInSeconds = 3600): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("HTTP auth interceptors (token, error, authorize)", () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let store: Store;
  let routerSpy: jasmine.SpyObj<Router>;
  let snackbarSpy: jasmine.SpyObj<SnackBarService>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;

  const adminToken = createTestJwt({ _id: "1", role: EClientRole.ADMIN });
  const expiredAdminToken = createTestJwt({ _id: "1", role: EClientRole.ADMIN }, -60);
  const trainerToken = createTestJwt({ _id: "2", role: EClientRole.TRAINER });
  const userToken = createTestJwt({ _id: "3", role: EClientRole.CLIENT });

  beforeEach(() => {
    routerSpy = jasmine.createSpyObj<Router>("Router", ["navigate"]);
    snackbarSpy = jasmine.createSpyObj<SnackBarService>("SnackBarService", ["showError"]);
    authServiceSpy = jasmine.createSpyObj<AuthService>("AuthService", [
      "getNewToken",
      "logoutFirebase",
    ]);
    authServiceSpy.logoutFirebase.and.returnValue(Promise.resolve());

    TestBed.configureTestingModule({
      imports: [NgxsModule.forRoot([AuthState])],
      providers: [
        provideHttpClient(
          withInterceptors([tokenInterceptor, errorInterceptor, authorizeInterceptor]),
        ),
        provideHttpClientTesting(),
        { provide: Router, useValue: routerSpy },
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: AuthService, useValue: authServiceSpy },
        UtilsService,
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    store = TestBed.inject(Store);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it("attaches Authorization header for both Admin and Trainer tokens", () => {
    for (const token of [adminToken, trainerToken]) {
      store.reset({
        auth: {
          auth: { accessToken: token, refreshToken: token },
          loading: false,
          preferences: null,
        },
      });

      http.get("/api/clients").subscribe();

      const req = httpMock.expectOne("/api/clients");
      expect(req.request.headers.get("Authorization")).toBe(`Bearer ${token}`);
      req.flush([]);
    }
  });

  it("blocks outgoing protected requests when a User token is in state and clears session once", (done) => {
    store.reset({
      auth: {
        auth: { accessToken: userToken, refreshToken: userToken },
        loading: false,
        preferences: null,
      },
    });

    http.get("/api/clients").subscribe({
      next: () => done.fail("Expected request with User token to be blocked"),
      error: (err) => {
        expect(isAdminAccessDeniedError(err)).toBeTrue();
        expect(store.selectSnapshot(AuthState.accessToken)).toBeUndefined();
        expect(routerSpy.navigate).toHaveBeenCalledWith(["/auth/login"]);
        expect(snackbarSpy.showError).toHaveBeenCalledTimes(1);
        expect(snackbarSpy.showError).toHaveBeenCalledWith(
          ADMIN_ACCESS_DENIED_TITLE,
          ADMIN_ACCESS_DENIED_MESSAGE,
        );
        done();
      },
    });

    httpMock.expectNone("/api/clients");
  });

  it("keeps Trainer logged in on 403 Forbidden, redirects to /, shows message, and does not loop", (done) => {
    store.reset({
      auth: {
        auth: { accessToken: trainerToken, refreshToken: trainerToken },
        loading: false,
        preferences: null,
      },
    });

    http.get("/api/payments").subscribe({
      next: () => done.fail("Expected 403 error"),
      error: (err) => {
        expect(err.status).toBe(403);
        expect(authServiceSpy.getNewToken).not.toHaveBeenCalled();
        expect(store.selectSnapshot(AuthState.accessToken)).toBe(trainerToken);
        expect(store.selectSnapshot(AuthState.isTrainer)).toBeTrue();
        expect(routerSpy.navigate).toHaveBeenCalledWith(["/"]);
        expect(snackbarSpy.showError).toHaveBeenCalledTimes(1);
        expect(snackbarSpy.showError).toHaveBeenCalledWith(
          SECTION_ACCESS_DENIED_TITLE,
          SECTION_ACCESS_DENIED_MESSAGE,
        );
        done();
      },
    });

    const req = httpMock.expectOne("/api/payments");
    req.flush(
      { message: "El usuario no tiene el rol requerido" },
      { status: 403, statusText: "Forbidden" },
    );
  });

  it("handles 403 Forbidden with role denial for Admin without triggering GetNewToken (no loop)", (done) => {
    store.reset({
      auth: {
        auth: { accessToken: expiredAdminToken, refreshToken: adminToken },
        loading: false,
        preferences: null,
      },
    });

    http.get("/api/clients").subscribe({
      next: () => done.fail("Expected 403 error"),
      error: (err) => {
        expect(err.status).toBe(403);
        expect(authServiceSpy.getNewToken).not.toHaveBeenCalled();
        expect(store.selectSnapshot(AuthState.accessToken)).toBeUndefined();
        expect(routerSpy.navigate).toHaveBeenCalledWith(["/auth/login"]);
        done();
      },
    });

    const req = httpMock.expectOne("/api/clients");
    req.flush(
      { message: "El usuario no tiene el rol requerido" },
      { status: 403, statusText: "Forbidden" },
    );
  });

  it("keeps session and does not redirect to login when refresh fails with 503 after 401", (done) => {
    store.reset({
      auth: {
        auth: { accessToken: expiredAdminToken, refreshToken: adminToken },
        loading: false,
        preferences: null,
      },
    });
    authServiceSpy.getNewToken.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 503, statusText: "Service Unavailable" })),
    );

    http.get("/api/clients").subscribe({
      next: () => done.fail("Expected original 401 error to propagate"),
      error: (err) => {
        expect(err.status).toBe(401);
        expect(authServiceSpy.getNewToken).toHaveBeenCalledTimes(1);
        expect(store.selectSnapshot(AuthState.accessToken)).toBe(expiredAdminToken);
        expect(store.selectSnapshot(AuthState.refreshToken)).toBe(adminToken);
        expect(routerSpy.navigate).not.toHaveBeenCalled();
        done();
      },
    });

    const req = httpMock.expectOne("/api/clients");
    req.flush({ message: "Token expired" }, { status: 401, statusText: "Unauthorized" });
  });

  it("clears session and redirects to login when refresh fails definitively with 401 after 401", (done) => {
    store.reset({
      auth: {
        auth: { accessToken: expiredAdminToken, refreshToken: adminToken },
        loading: false,
        preferences: null,
      },
    });
    authServiceSpy.getNewToken.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 401, statusText: "Unauthorized" })),
    );

    http.get("/api/clients").subscribe({
      next: () => done.fail("Expected original 401 error to propagate"),
      error: (err) => {
        expect(err.status).toBe(401);
        expect(authServiceSpy.getNewToken).toHaveBeenCalledTimes(1);
        expect(store.selectSnapshot(AuthState.accessToken)).toBeUndefined();
        expect(routerSpy.navigate).toHaveBeenCalledWith(["/auth/login"]);
        done();
      },
    });

    const req = httpMock.expectOne("/api/clients");
    req.flush({ message: "Token expired" }, { status: 401, statusText: "Unauthorized" });
  });

  it("does not log out on network error (status 0) when access token is still valid", (done) => {
    store.reset({
      auth: {
        auth: { accessToken: adminToken, refreshToken: adminToken },
        loading: false,
        preferences: null,
      },
    });

    http.get("/api/clients").subscribe({
      next: () => done.fail("Expected network error"),
      error: (err) => {
        expect(err.status).toBe(0);
        expect(authServiceSpy.getNewToken).not.toHaveBeenCalled();
        expect(store.selectSnapshot(AuthState.accessToken)).toBe(adminToken);
        expect(routerSpy.navigate).not.toHaveBeenCalled();
        done();
      },
    });

    const req = httpMock.expectOne("/api/clients");
    req.error(new ProgressEvent("error"));
  });

  it("does not trigger GetNewToken on 401 from /auth/refreshToken (no infinite loop)", (done) => {
    store.reset({
      auth: {
        auth: { accessToken: expiredAdminToken, refreshToken: adminToken },
        loading: false,
        preferences: null,
      },
    });

    http.post("/api/auth/refreshToken", { refreshToken: adminToken }).subscribe({
      next: () => done.fail("Expected 401 error"),
      error: (err) => {
        expect(err.status).toBe(401);
        expect(authServiceSpy.getNewToken).not.toHaveBeenCalled();
        done();
      },
    });

    const req = httpMock.expectOne("/api/auth/refreshToken");
    req.flush({ message: "Unauthorized" }, { status: 401, statusText: "Unauthorized" });
  });

  it("keeps Admin and Trainer on the page when a secondary request answers 403", () => {
    for (const token of [adminToken, trainerToken]) {
      store.reset({
        auth: { auth: { accessToken: token, refreshToken: token }, loading: false, preferences: null },
      });
      let status = 0;
      http.get("/api/clients/1/last-contact", { context: secondaryRequest() }).subscribe({
        error: (err) => {
          status = err.status;
        },
      });
      httpMock
        .expectOne("/api/clients/1/last-contact")
        .flush(
          { success: false, data: { message: "El usuario no tiene el rol requerido" } },
          { status: 403, statusText: "Forbidden" },
        );

      expect(status).toBe(403);
      expect(routerSpy.navigate).not.toHaveBeenCalled();
      expect(snackbarSpy.showError).not.toHaveBeenCalled();
      expect(store.selectSnapshot(AuthState.accessToken)).toBe(token);
    }
  });
});
