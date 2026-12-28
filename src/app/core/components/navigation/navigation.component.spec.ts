import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { EClientRole } from "@core/enums/client-role.enum";
import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import { AuthService } from "@features/auth/services/auth.service";
import { AuthState } from "@features/auth/state/auth.state";
import { NgxsModule, Store } from "@ngxs/store";
import { NavigationComponent } from "./navigation.component";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("NavigationComponent", () => {
  let component: NavigationComponent;
  let fixture: ComponentFixture<NavigationComponent>;
  let store: Store;

  const adminToken = createTestJwt({ _id: "1", role: EClientRole.ADMIN });
  const trainerToken = createTestJwt({ _id: "2", role: EClientRole.TRAINER });

  beforeEach(async () => {
    const authServiceSpy = jasmine.createSpyObj<AuthService>("AuthService", ["logoutFirebase"]);
    authServiceSpy.logoutFirebase.and.returnValue(Promise.resolve());
    const snackbarSpy = jasmine.createSpyObj<SnackBarService>("SnackBarService", ["showError"]);
    const utilsSpy = jasmine.createSpyObj<UtilsService>("UtilsService", ["cleanStorage"], {
      isBrowser: true,
    });

    await TestBed.configureTestingModule({
      imports: [NavigationComponent, NgxsModule.forRoot([AuthState])],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authServiceSpy },
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: UtilsService, useValue: utilsSpy },
      ],
    }).compileComponents();

    store = TestBed.inject(Store);
    fixture = TestBed.createComponent(NavigationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("shows Pagos and Configuracion links for Admin", () => {
    store.reset({
      auth: {
        auth: { accessToken: adminToken, refreshToken: adminToken },
        loading: false,
        preferences: null,
      },
    });
    fixture.detectChanges();

    const nativeEl: HTMLElement = fixture.nativeElement;
    expect(nativeEl.querySelector('a[routerLink="/pagos"]')).not.toBeNull();
    expect(nativeEl.querySelector('a[routerLink="/configuracion"]')).not.toBeNull();
    expect(nativeEl.querySelector('a[routerLink="clientes"]')).not.toBeNull();
  });

  it("hides Pagos and Configuracion links for Trainer while keeping other menu items visible", () => {
    store.reset({
      auth: {
        auth: { accessToken: trainerToken, refreshToken: trainerToken },
        loading: false,
        preferences: null,
      },
    });
    fixture.detectChanges();

    const nativeEl: HTMLElement = fixture.nativeElement;
    expect(nativeEl.querySelector('a[routerLink="/pagos"]')).toBeNull();
    expect(nativeEl.querySelector('a[routerLink="/configuracion"]')).toBeNull();
    expect(nativeEl.querySelector('a[routerLink="clientes"]')).not.toBeNull();
    expect(nativeEl.querySelector('a[routerLink="/horarios"]')).not.toBeNull();
    expect(nativeEl.querySelector('a[routerLink="/rutinas"]')).not.toBeNull();
    expect(nativeEl.querySelector('a[routerLink="/planes"]')).not.toBeNull();
  });
});
