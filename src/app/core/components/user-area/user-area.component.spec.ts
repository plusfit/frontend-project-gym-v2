import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { EClientRole } from "@core/enums/client-role.enum";
import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import { AuthService } from "@features/auth/services/auth.service";
import { AuthState } from "@features/auth/state/auth.state";
import { NgxsModule, Store } from "@ngxs/store";
import { UserAreaComponent } from "./user-area.component";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("UserAreaComponent", () => {
  let component: UserAreaComponent;
  let fixture: ComponentFixture<UserAreaComponent>;
  let store: Store;

  const adminToken = createTestJwt({ _id: "1", role: EClientRole.ADMIN });
  const trainerToken = createTestJwt({ _id: "2", role: EClientRole.TRAINER });

  beforeEach(async () => {
    const routerSpy = jasmine.createSpyObj<Router>("Router", ["navigate"]);
    const authServiceSpy = jasmine.createSpyObj<AuthService>("AuthService", ["logoutFirebase"]);
    authServiceSpy.logoutFirebase.and.returnValue(Promise.resolve());
    const snackbarSpy = jasmine.createSpyObj<SnackBarService>("SnackBarService", ["showError"]);
    const utilsSpy = jasmine.createSpyObj<UtilsService>("UtilsService", ["cleanStorage"], {
      isBrowser: true,
    });

    await TestBed.configureTestingModule({
      imports: [UserAreaComponent, NgxsModule.forRoot([AuthState])],
      providers: [
        { provide: Router, useValue: routerSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: UtilsService, useValue: utilsSpy },
      ],
    }).compileComponents();

    store = TestBed.inject(Store);
    fixture = TestBed.createComponent(UserAreaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("displays 'Entrenador' label when logged in as Trainer and 'Administrador' for Admin", () => {
    store.reset({
      auth: {
        auth: { accessToken: trainerToken, refreshToken: trainerToken },
        loading: false,
        preferences: null,
      },
    });
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="user-role-label"]')?.textContent?.trim(),
    ).toBe("Entrenador");

    store.reset({
      auth: {
        auth: { accessToken: adminToken, refreshToken: adminToken },
        loading: false,
        preferences: null,
      },
    });
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="user-role-label"]')?.textContent?.trim(),
    ).toBe("Administrador");
  });
});
