import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { Router } from "@angular/router";
import { EClientRole } from "@core/enums/client-role.enum";
import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import {
  SECTION_ACCESS_DENIED_MESSAGE,
  SECTION_ACCESS_DENIED_TITLE,
} from "@core/utilities/jwt-role.helper";
import { AuthService } from "@features/auth/services/auth.service";
import { AuthState } from "@features/auth/state/auth.state";
import { Actions, NgxsModule, Store } from "@ngxs/store";
import { EMPTY } from "rxjs";
import { ClientPageComponent } from "./client-page.component";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("ClientPageComponent role-based payment controls", () => {
  let fixture: ComponentFixture<ClientPageComponent>;
  let component: ClientPageComponent;
  let store: Store;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackbarSpy: jasmine.SpyObj<SnackBarService>;

  const adminToken = createTestJwt({ _id: "1", role: EClientRole.ADMIN });
  const trainerToken = createTestJwt({ _id: "2", role: EClientRole.TRAINER });

  beforeEach(async () => {
    dialogSpy = jasmine.createSpyObj<MatDialog>("MatDialog", ["open"]);
    snackbarSpy = jasmine.createSpyObj<SnackBarService>("SnackBarService", [
      "showError",
      "showSuccess",
    ]);
    const routerSpy = jasmine.createSpyObj<Router>("Router", ["navigate"]);
    const authServiceSpy = jasmine.createSpyObj<AuthService>("AuthService", ["logoutFirebase"]);
    authServiceSpy.logoutFirebase.and.returnValue(Promise.resolve());
    const utilsSpy = jasmine.createSpyObj<UtilsService>("UtilsService", ["cleanStorage"], {
      isBrowser: true,
    });

    await TestBed.configureTestingModule({
      imports: [ClientPageComponent, NoopAnimationsModule, NgxsModule.forRoot([AuthState])],
      providers: [
        { provide: MatDialog, useValue: dialogSpy },
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: Router, useValue: routerSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: UtilsService, useValue: utilsSpy },
        { provide: Actions, useValue: EMPTY },
      ],
    }).compileComponents();

    store = TestBed.inject(Store);
    spyOn(store, "dispatch").and.returnValue(EMPTY);
  });

  it("shows estadoPago column and payment actions for Admin", () => {
    store.reset({
      auth: {
        auth: { accessToken: adminToken, refreshToken: adminToken },
        loading: false,
        preferences: null,
      },
      clients: {
        clients: [],
        total: 0,
        loading: false,
      },
    });

    fixture = TestBed.createComponent(ClientPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.isAdmin).toBeTrue();
    expect(component.displayedColumns).toContain("estadoPago");
  });

  it("hides estadoPago column and blocks addPayment for Trainer", () => {
    store.reset({
      auth: {
        auth: { accessToken: trainerToken, refreshToken: trainerToken },
        loading: false,
        preferences: null,
      },
      clients: {
        clients: [],
        total: 0,
        loading: false,
      },
    });

    fixture = TestBed.createComponent(ClientPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.isAdmin).toBeFalse();
    expect(component.displayedColumns).not.toContain("estadoPago");

    component.addPayment({ _id: "client-1", userInfo: { name: "Test" } });
    expect(dialogSpy.open).not.toHaveBeenCalled();
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      SECTION_ACCESS_DENIED_TITLE,
      SECTION_ACCESS_DENIED_MESSAGE,
    );
  });
});
