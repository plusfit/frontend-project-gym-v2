import { ComponentFixture, TestBed } from "@angular/core/testing";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { Router } from "@angular/router";
import { EClientRole } from "@core/enums/client-role.enum";
import { RecaptchaService } from "@core/services/recaptcha.service";
import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import {
  ADMIN_ACCESS_DENIED_MESSAGE,
  ADMIN_ACCESS_DENIED_TITLE,
} from "@core/utilities/jwt-role.helper";
import { AuthService } from "@features/auth/services/auth.service";
import { AuthState } from "@features/auth/state/auth.state";
import { NgxsModule, Store } from "@ngxs/store";
import { of } from "rxjs";
import { LoginFormComponent } from "./login-form.component";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("LoginFormComponent", () => {
  let component: LoginFormComponent;
  let fixture: ComponentFixture<LoginFormComponent>;
  let store: Store;
  let routerSpy: jasmine.SpyObj<Router>;
  let snackbarSpy: jasmine.SpyObj<SnackBarService>;
  let recaptchaSpy: jasmine.SpyObj<RecaptchaService>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let utilsServiceSpy: jasmine.SpyObj<UtilsService>;

  const adminToken = createTestJwt({ _id: "1", email: "admin@gym.com", role: EClientRole.ADMIN });
  const trainerToken = createTestJwt({
    _id: "2",
    email: "trainer@gym.com",
    role: EClientRole.TRAINER,
  });
  const userToken = createTestJwt({ _id: "3", email: "user@gym.com", role: EClientRole.CLIENT });

  beforeEach(async () => {
    routerSpy = jasmine.createSpyObj<Router>("Router", ["navigate"]);
    snackbarSpy = jasmine.createSpyObj<SnackBarService>("SnackBarService", [
      "showError",
      "showSuccess",
    ]);
    recaptchaSpy = jasmine.createSpyObj<RecaptchaService>("RecaptchaService", ["executeRecaptcha"]);
    recaptchaSpy.executeRecaptcha.and.returnValue(of("mock-recaptcha-token"));

    authServiceSpy = jasmine.createSpyObj<AuthService>("AuthService", [
      "loginFirebase",
      "login",
      "logoutFirebase",
    ]);
    authServiceSpy.loginFirebase.and.returnValue(
      of({ _tokenResponse: { idToken: "firebase-id-token" } }),
    );
    authServiceSpy.logoutFirebase.and.returnValue(Promise.resolve());

    utilsServiceSpy = jasmine.createSpyObj<UtilsService>("UtilsService", ["cleanStorage"], {
      isBrowser: true,
    });

    await TestBed.configureTestingModule({
      imports: [LoginFormComponent, NoopAnimationsModule, NgxsModule.forRoot([AuthState])],
      providers: [
        { provide: Router, useValue: routerSpy },
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: RecaptchaService, useValue: recaptchaSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: UtilsService, useValue: utilsServiceSpy },
      ],
    }).compileComponents();

    store = TestBed.inject(Store);
    fixture = TestBed.createComponent(LoginFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("logs in an Admin user and navigates to the dashboard", () => {
    authServiceSpy.login.and.returnValue(
      of({
        success: true,
        data: { accessToken: adminToken, refreshToken: adminToken },
      } as any),
    );

    component.loginForm.setValue({
      identifier: "admin@gym.com",
      password: "Password1!",
    });

    component.login();

    expect(store.selectSnapshot(AuthState.isAdmin)).toBeTrue();
    expect(store.selectSnapshot(AuthState.canAccessPanel)).toBeTrue();
    expect(store.selectSnapshot(AuthState.accessToken)).toBe(adminToken);
    expect(routerSpy.navigate).toHaveBeenCalledWith(["/"]);
    expect(snackbarSpy.showSuccess).toHaveBeenCalledWith("Éxito!", "Bienvenido");
    expect(snackbarSpy.showError).not.toHaveBeenCalled();
  });

  it("logs in a Trainer user and navigates to the dashboard", () => {
    authServiceSpy.login.and.returnValue(
      of({
        success: true,
        data: { accessToken: trainerToken, refreshToken: trainerToken },
      } as any),
    );

    component.loginForm.setValue({
      identifier: "trainer@gym.com",
      password: "Password1!",
    });

    component.login();

    expect(store.selectSnapshot(AuthState.isAdmin)).toBeFalse();
    expect(store.selectSnapshot(AuthState.isTrainer)).toBeTrue();
    expect(store.selectSnapshot(AuthState.canAccessPanel)).toBeTrue();
    expect(store.selectSnapshot(AuthState.accessToken)).toBe(trainerToken);
    expect(routerSpy.navigate).toHaveBeenCalledWith(["/"]);
    expect(snackbarSpy.showSuccess).toHaveBeenCalledWith("Éxito!", "Bienvenido");
    expect(snackbarSpy.showError).not.toHaveBeenCalled();
  });

  it("rejects a User login, clears auth state and storage, stays on login, and shows error message", () => {
    authServiceSpy.login.and.returnValue(
      of({
        success: true,
        data: { accessToken: userToken, refreshToken: userToken },
      } as any),
    );

    component.loginForm.setValue({
      identifier: "user@gym.com",
      password: "Password1!",
    });

    component.login();

    expect(store.selectSnapshot(AuthState.isAdmin)).toBeFalse();
    expect(store.selectSnapshot(AuthState.isTrainer)).toBeFalse();
    expect(store.selectSnapshot(AuthState.isAuthenticated)).toBeFalse();
    expect(store.selectSnapshot(AuthState.accessToken)).toBeUndefined();
    expect(utilsServiceSpy.cleanStorage).toHaveBeenCalled();
    expect(authServiceSpy.logoutFirebase).toHaveBeenCalled();
    expect(routerSpy.navigate).not.toHaveBeenCalled();
    expect(snackbarSpy.showSuccess).not.toHaveBeenCalled();
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      ADMIN_ACCESS_DENIED_TITLE,
      ADMIN_ACCESS_DENIED_MESSAGE,
    );
  });
});
