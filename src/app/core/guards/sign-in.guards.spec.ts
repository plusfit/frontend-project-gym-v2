import { TestBed } from "@angular/core/testing";
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from "@angular/router";
import { EClientRole } from "@core/enums/client-role.enum";
import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import {
  ADMIN_ACCESS_DENIED_MESSAGE,
  ADMIN_ACCESS_DENIED_TITLE,
  SECTION_ACCESS_DENIED_MESSAGE,
  SECTION_ACCESS_DENIED_TITLE,
} from "@core/utilities/jwt-role.helper";
import { AuthService } from "@features/auth/services/auth.service";
import { AuthState } from "@features/auth/state/auth.state";
import { NgxsModule, Store } from "@ngxs/store";
import { adminOnlyGuard } from "./admin-only.guard";
import { authGuard } from "./auth.guards";
import { signInGuard } from "./sign-in.guards";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("Route guards (signInGuard, authGuard & adminOnlyGuard)", () => {
  let store: Store;
  let routerSpy: jasmine.SpyObj<Router>;
  let snackbarSpy: jasmine.SpyObj<SnackBarService>;
  let utilsServiceSpy: jasmine.SpyObj<UtilsService>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;

  const adminToken = createTestJwt({ _id: "1", role: EClientRole.ADMIN });
  const trainerToken = createTestJwt({ _id: "2", role: EClientRole.TRAINER });
  const userToken = createTestJwt({ _id: "3", role: EClientRole.CLIENT });
  const missingRoleToken = createTestJwt({ _id: "4" });
  const unknownRoleToken = createTestJwt({ _id: "5", role: "Client" });

  beforeEach(() => {
    routerSpy = jasmine.createSpyObj<Router>("Router", ["navigate"]);
    snackbarSpy = jasmine.createSpyObj<SnackBarService>("SnackBarService", ["showError"]);
    utilsServiceSpy = jasmine.createSpyObj<UtilsService>("UtilsService", ["cleanStorage"], {
      isBrowser: true,
    });
    authServiceSpy = jasmine.createSpyObj<AuthService>("AuthService", ["logoutFirebase"]);
    authServiceSpy.logoutFirebase.and.returnValue(Promise.resolve());

    TestBed.configureTestingModule({
      imports: [NgxsModule.forRoot([AuthState])],
      providers: [
        { provide: Router, useValue: routerSpy },
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: UtilsService, useValue: utilsServiceSpy },
        { provide: AuthService, useValue: authServiceSpy },
      ],
    });

    store = TestBed.inject(Store);
  });

  function runSignInGuard() {
    return TestBed.runInInjectionContext(() =>
      signInGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  function runAuthGuard() {
    return TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  function runAdminOnlyGuard() {
    return TestBed.runInInjectionContext(() =>
      adminOnlyGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  it("allows access to protected dashboard routes for both Admin and Trainer", () => {
    for (const token of [adminToken, trainerToken]) {
      store.reset({
        auth: {
          auth: { accessToken: token, refreshToken: token },
          loading: false,
          preferences: null,
        },
      });

      expect(runSignInGuard()).toBeTrue();
      expect(routerSpy.navigate).not.toHaveBeenCalled();
      expect(snackbarSpy.showError).not.toHaveBeenCalled();
    }
  });

  it("redirects unauthenticated visitors without showing an access-denied snackbar", () => {
    store.reset({
      auth: {
        auth: null,
        loading: false,
        preferences: null,
      },
    });

    expect(runSignInGuard()).toBeFalse();
    expect(routerSpy.navigate).toHaveBeenCalledWith(["/auth/login"]);
    expect(snackbarSpy.showError).not.toHaveBeenCalled();
    expect(utilsServiceSpy.cleanStorage).not.toHaveBeenCalled();
  });

  it("rejects a stored User token, clears session, shows error, and redirects to /auth/login", () => {
    store.reset({
      auth: {
        auth: { accessToken: userToken, refreshToken: userToken },
        loading: false,
        preferences: null,
      },
    });

    expect(runSignInGuard()).toBeFalse();
    expect(store.selectSnapshot(AuthState.accessToken)).toBeUndefined();
    expect(store.selectSnapshot(AuthState.canAccessPanel)).toBeFalse();
    expect(utilsServiceSpy.cleanStorage).toHaveBeenCalled();
    expect(authServiceSpy.logoutFirebase).toHaveBeenCalled();
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      ADMIN_ACCESS_DENIED_TITLE,
      ADMIN_ACCESS_DENIED_MESSAGE,
    );
    expect(routerSpy.navigate).toHaveBeenCalledWith(["/auth/login"]);
  });

  it("rejects stored tokens with missing, unknown, or malformed roles", () => {
    for (const invalidToken of [missingRoleToken, unknownRoleToken, "malformed.token"]) {
      routerSpy.navigate.calls.reset();
      snackbarSpy.showError.calls.reset();
      utilsServiceSpy.cleanStorage.calls.reset();

      store.reset({
        auth: {
          auth: { accessToken: invalidToken, refreshToken: invalidToken },
          loading: false,
          preferences: null,
        },
      });

      expect(runSignInGuard()).toBeFalse();
      expect(store.selectSnapshot(AuthState.accessToken)).toBeUndefined();
      expect(utilsServiceSpy.cleanStorage).toHaveBeenCalled();
      expect(snackbarSpy.showError).toHaveBeenCalledWith(
        ADMIN_ACCESS_DENIED_TITLE,
        ADMIN_ACCESS_DENIED_MESSAGE,
      );
      expect(routerSpy.navigate).toHaveBeenCalledWith(["/auth/login"]);
    }
  });

  it("authGuard clears stale User session and allows access to /auth/login", () => {
    store.reset({
      auth: {
        auth: { accessToken: userToken, refreshToken: userToken },
        loading: false,
        preferences: null,
      },
    });

    expect(runAuthGuard()).toBeTrue();
    expect(store.selectSnapshot(AuthState.accessToken)).toBeUndefined();
    expect(utilsServiceSpy.cleanStorage).toHaveBeenCalled();
  });

  it("authGuard redirects authenticated Admin and Trainer users away from /auth/login to /", () => {
    for (const token of [adminToken, trainerToken]) {
      routerSpy.navigate.calls.reset();
      store.reset({
        auth: {
          auth: { accessToken: token, refreshToken: token },
          loading: false,
          preferences: null,
        },
      });

      expect(runAuthGuard()).toBeFalse();
      expect(routerSpy.navigate).toHaveBeenCalledWith(["/"]);
    }
  });

  it("adminOnlyGuard allows Admin access to Payments and Configuration routes", () => {
    store.reset({
      auth: {
        auth: { accessToken: adminToken, refreshToken: adminToken },
        loading: false,
        preferences: null,
      },
    });

    expect(runAdminOnlyGuard()).toBeTrue();
    expect(routerSpy.navigate).not.toHaveBeenCalled();
    expect(snackbarSpy.showError).not.toHaveBeenCalled();
  });

  it("adminOnlyGuard blocks Trainer, redirects to /, shows Spanish message, and preserves session", () => {
    store.reset({
      auth: {
        auth: { accessToken: trainerToken, refreshToken: trainerToken },
        loading: false,
        preferences: null,
      },
    });

    expect(runAdminOnlyGuard()).toBeFalse();
    expect(routerSpy.navigate).toHaveBeenCalledWith(["/"]);
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      SECTION_ACCESS_DENIED_TITLE,
      SECTION_ACCESS_DENIED_MESSAGE,
    );
    expect(store.selectSnapshot(AuthState.accessToken)).toBe(trainerToken);
    expect(store.selectSnapshot(AuthState.isTrainer)).toBeTrue();
    expect(utilsServiceSpy.cleanStorage).not.toHaveBeenCalled();
    expect(authServiceSpy.logoutFirebase).not.toHaveBeenCalled();
  });

  it("adminOnlyGuard logs out User token and redirects to /auth/login", () => {
    store.reset({
      auth: {
        auth: { accessToken: userToken, refreshToken: userToken },
        loading: false,
        preferences: null,
      },
    });

    expect(runAdminOnlyGuard()).toBeFalse();
    expect(store.selectSnapshot(AuthState.accessToken)).toBeUndefined();
    expect(utilsServiceSpy.cleanStorage).toHaveBeenCalled();
    expect(routerSpy.navigate).toHaveBeenCalledWith(["/auth/login"]);
  });
});
