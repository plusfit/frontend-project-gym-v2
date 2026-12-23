import { TestBed } from "@angular/core/testing";
import { EClientRole } from "@core/enums/client-role.enum";
import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import {
  ADMIN_ACCESS_DENIED_MESSAGE,
  ADMIN_ACCESS_DENIED_TITLE,
  isAdminAccessDeniedError,
} from "@core/utilities/jwt-role.helper";
import { NgxsModule, Store } from "@ngxs/store";
import { of, throwError } from "rxjs";
import { AuthService } from "../services/auth.service";
import { GetNewToken, Login, Register, SetMockAuth } from "./auth.actions";
import { AuthState } from "./auth.state";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("AuthState admin role enforcement", () => {
  let store: Store;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let snackbarSpy: jasmine.SpyObj<SnackBarService>;
  let utilsServiceSpy: jasmine.SpyObj<UtilsService>;

  const adminAccessToken = createTestJwt({
    _id: "admin-1",
    email: "admin@plusfit.uy",
    role: EClientRole.ADMIN,
  });
  const adminRefreshToken = createTestJwt({
    _id: "admin-1",
    email: "admin@plusfit.uy",
    role: EClientRole.ADMIN,
  });
  const userAccessToken = createTestJwt({
    _id: "user-1",
    email: "client@plusfit.uy",
    role: EClientRole.CLIENT,
  });
  const userRefreshToken = createTestJwt({
    _id: "user-1",
    email: "client@plusfit.uy",
    role: EClientRole.CLIENT,
  });
  const missingRoleToken = createTestJwt({
    _id: "unknown-1",
    email: "norole@plusfit.uy",
  });

  beforeEach(() => {
    authServiceSpy = jasmine.createSpyObj<AuthService>("AuthService", [
      "loginFirebase",
      "login",
      "getNewToken",
      "logoutFirebase",
    ]);
    authServiceSpy.logoutFirebase.and.returnValue(Promise.resolve());

    snackbarSpy = jasmine.createSpyObj<SnackBarService>("SnackBarService", [
      "showError",
      "showSuccess",
    ]);

    utilsServiceSpy = jasmine.createSpyObj<UtilsService>(
      "UtilsService",
      ["cleanStorage", "isTokenExpired", "getRoleFromToken", "isAdminToken"],
      { isBrowser: true },
    );

    TestBed.configureTestingModule({
      imports: [NgxsModule.forRoot([AuthState])],
      providers: [
        { provide: AuthService, useValue: authServiceSpy },
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: UtilsService, useValue: utilsServiceSpy },
      ],
    });

    store = TestBed.inject(Store);
  });

  it("allows Admin login and persists auth tokens in state", (done) => {
    authServiceSpy.loginFirebase.and.returnValue(
      of({ _tokenResponse: { idToken: "firebase-id-token" } }),
    );
    authServiceSpy.login.and.returnValue(
      of({
        success: true,
        data: { accessToken: adminAccessToken, refreshToken: adminRefreshToken },
      } as any),
    );

    store
      .dispatch(
        new Login({
          identifier: "admin@plusfit.uy",
          password: "Password1!",
          recaptchaToken: "recaptcha-token",
        }),
      )
      .subscribe({
        next: () => {
          expect(store.selectSnapshot(AuthState.isAdmin)).toBeTrue();
          expect(store.selectSnapshot(AuthState.isAuthenticated)).toBeTrue();
          expect(store.selectSnapshot(AuthState.accessToken)).toBe(adminAccessToken);
          expect(store.selectSnapshot(AuthState.refreshToken)).toBe(adminRefreshToken);
          expect(store.selectSnapshot(AuthState.authLoading)).toBeFalse();
          expect(snackbarSpy.showError).not.toHaveBeenCalled();
          done();
        },
        error: done.fail,
      });
  });

  it("rejects User login, clears auth state and storage, signs out Firebase, and shows error message", (done) => {
    authServiceSpy.loginFirebase.and.returnValue(
      of({ _tokenResponse: { idToken: "firebase-user-token" } }),
    );
    authServiceSpy.login.and.returnValue(
      of({
        success: true,
        data: { accessToken: userAccessToken, refreshToken: userRefreshToken },
      } as any),
    );

    store
      .dispatch(
        new Login({
          identifier: "client@plusfit.uy",
          password: "Password1!",
          recaptchaToken: "recaptcha-token",
        }),
      )
      .subscribe({
        next: () => done.fail("Expected User login to fail"),
        error: (err) => {
          expect(isAdminAccessDeniedError(err)).toBeTrue();
          expect(store.selectSnapshot(AuthState.accessToken)).toBeUndefined();
          expect(store.selectSnapshot(AuthState.refreshToken)).toBeUndefined();
          expect(store.selectSnapshot(AuthState.isAdmin)).toBeFalse();
          expect(store.selectSnapshot(AuthState.isAuthenticated)).toBeFalse();
          expect(store.selectSnapshot(AuthState.authLoading)).toBeFalse();
          expect(utilsServiceSpy.cleanStorage).toHaveBeenCalled();
          expect(authServiceSpy.logoutFirebase).toHaveBeenCalled();
          expect(snackbarSpy.showError).toHaveBeenCalledWith(
            ADMIN_ACCESS_DENIED_TITLE,
            ADMIN_ACCESS_DENIED_MESSAGE,
          );
          done();
        },
      });
  });

  it("rejects login when token has no role claim", (done) => {
    authServiceSpy.loginFirebase.and.returnValue(
      of({ _tokenResponse: { idToken: "firebase-token" } }),
    );
    authServiceSpy.login.and.returnValue(
      of({
        success: true,
        data: { accessToken: missingRoleToken, refreshToken: missingRoleToken },
      } as any),
    );

    store
      .dispatch(new Login({ identifier: "norole@plusfit.uy", password: "Password1!" }))
      .subscribe({
        next: () => done.fail("Expected missing-role login to fail"),
        error: (err) => {
          expect(isAdminAccessDeniedError(err)).toBeTrue();
          expect(store.selectSnapshot(AuthState.isAuthenticated)).toBeFalse();
          expect(utilsServiceSpy.cleanStorage).toHaveBeenCalled();
          done();
        },
      });
  });

  it("rejects GetNewToken when refresh token belongs to a User without calling backend", (done) => {
    store.reset({
      auth: {
        auth: { accessToken: userAccessToken, refreshToken: userRefreshToken },
        loading: false,
        preferences: null,
      },
    });

    store.dispatch(new GetNewToken({ refreshToken: userRefreshToken })).subscribe({
      next: () => done.fail("Expected non-Admin refresh token to be rejected"),
      error: (err) => {
        expect(isAdminAccessDeniedError(err)).toBeTrue();
        expect(authServiceSpy.getNewToken).not.toHaveBeenCalled();
        expect(store.selectSnapshot(AuthState.accessToken)).toBeUndefined();
        expect(utilsServiceSpy.cleanStorage).toHaveBeenCalled();
        expect(snackbarSpy.showError).toHaveBeenCalledWith(
          ADMIN_ACCESS_DENIED_TITLE,
          ADMIN_ACCESS_DENIED_MESSAGE,
        );
        done();
      },
    });
  });

  it("rejects GetNewToken when backend returns a non-Admin access token and clears session", (done) => {
    store.reset({
      auth: {
        auth: { accessToken: adminAccessToken, refreshToken: adminRefreshToken },
        loading: false,
        preferences: null,
      },
    });
    authServiceSpy.getNewToken.and.returnValue(
      of({
        success: true,
        data: { accessToken: userAccessToken, refreshToken: userRefreshToken },
      } as any),
    );

    store.dispatch(new GetNewToken({ refreshToken: adminRefreshToken })).subscribe({
      next: () => done.fail("Expected GetNewToken with User accessToken to be rejected"),
      error: (err) => {
        expect(isAdminAccessDeniedError(err)).toBeTrue();
        expect(store.selectSnapshot(AuthState.accessToken)).toBeUndefined();
        expect(store.selectSnapshot(AuthState.isAdmin)).toBeFalse();
        expect(utilsServiceSpy.cleanStorage).toHaveBeenCalled();
        expect(snackbarSpy.showError).toHaveBeenCalledWith(
          ADMIN_ACCESS_DENIED_TITLE,
          ADMIN_ACCESS_DENIED_MESSAGE,
        );
        done();
      },
    });
  });

  it("clears session when GetNewToken returns backend error payload { success: false }", (done) => {
    store.reset({
      auth: {
        auth: { accessToken: adminAccessToken, refreshToken: adminRefreshToken },
        loading: false,
        preferences: null,
      },
    });
    authServiceSpy.getNewToken.and.returnValue(
      of({
        success: true,
        data: { success: false, error: "Token de actualización inválido" },
      } as any),
    );

    store.dispatch(new GetNewToken({ refreshToken: adminRefreshToken })).subscribe({
      next: () => done.fail("Expected failed refresh payload to error"),
      error: () => {
        expect(store.selectSnapshot(AuthState.accessToken)).toBeUndefined();
        expect(utilsServiceSpy.cleanStorage).toHaveBeenCalled();
        done();
      },
    });
  });

  it("updates tokens on GetNewToken when new token has Admin role", (done) => {
    const refreshedAdminToken = createTestJwt({
      _id: "admin-1",
      email: "admin@plusfit.uy",
      role: EClientRole.ADMIN,
      refreshed: true,
    });
    authServiceSpy.getNewToken.and.returnValue(
      of({
        success: true,
        data: { accessToken: refreshedAdminToken, refreshToken: adminRefreshToken },
      } as any),
    );

    store.dispatch(new GetNewToken({ refreshToken: adminRefreshToken })).subscribe({
      next: () => {
        expect(store.selectSnapshot(AuthState.accessToken)).toBe(refreshedAdminToken);
        expect(store.selectSnapshot(AuthState.isAdmin)).toBeTrue();
        done();
      },
      error: done.fail,
    });
  });

  it("clears a rehydrated non-Admin session in ngxsOnInit", () => {
    const authState = TestBed.inject(AuthState);
    const setState = jasmine.createSpy("setState");
    const mockCtx = {
      getState: () => ({
        auth: { accessToken: userAccessToken, refreshToken: userRefreshToken },
        loading: false,
        preferences: null,
      }),
      setState,
    } as any;

    authState.ngxsOnInit(mockCtx);

    expect(setState).toHaveBeenCalledWith({
      auth: null,
      loading: false,
      preferences: null,
    });
    expect(utilsServiceSpy.cleanStorage).toHaveBeenCalled();
    expect(authServiceSpy.logoutFirebase).toHaveBeenCalled();
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      ADMIN_ACCESS_DENIED_TITLE,
      ADMIN_ACCESS_DENIED_MESSAGE,
    );
  });

  it("rejects Register action on the admin panel", (done) => {
    store
      .dispatch(new Register({ identifier: "newuser@plusfit.uy", password: "Password1!" }))
      .subscribe({
        next: () => done.fail("Expected Register to be rejected"),
        error: (err) => {
          expect(isAdminAccessDeniedError(err)).toBeTrue();
          expect(store.selectSnapshot(AuthState.isAuthenticated)).toBeFalse();
          expect(snackbarSpy.showError).toHaveBeenCalledWith(
            ADMIN_ACCESS_DENIED_TITLE,
            ADMIN_ACCESS_DENIED_MESSAGE,
          );
          done();
        },
      });
  });

  it("ignores non-Admin tokens in SetMockAuth", () => {
    store.dispatch(new SetMockAuth({ accessToken: userAccessToken, refreshToken: userRefreshToken }));
    expect(store.selectSnapshot(AuthState.accessToken)).toBeUndefined();
    expect(store.selectSnapshot(AuthState.isAdmin)).toBeFalse();
  });
});
