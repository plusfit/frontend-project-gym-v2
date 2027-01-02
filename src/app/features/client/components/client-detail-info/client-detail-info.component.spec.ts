import { ComponentFixture, TestBed } from "@angular/core/testing";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { EClientRole } from "@core/enums/client-role.enum";
import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import {
  SECTION_ACCESS_DENIED_MESSAGE,
  SECTION_ACCESS_DENIED_TITLE,
} from "@core/utilities/jwt-role.helper";
import { AuthService } from "@features/auth/services/auth.service";
import { AuthState } from "@features/auth/state/auth.state";
import { ClientService } from "@features/client/services/client.service";
import { GetUserPassword } from "@features/client/state/clients.actions";
import { ClientsState } from "@features/client/state/clients.state";
import { ExerciseService } from "@features/exercises/services/exercise.service";
import { PlansService } from "@features/plans/services/plan.service";
import { NotificationService } from "@features/notifications/services/notification.service";
import { NotificationsState } from "@features/notifications/state/notifications.state";
import { RoutineService } from "@features/routines/services/routine.service";
import { NgxsModule, Store } from "@ngxs/store";
import { of } from "rxjs";
import { environment } from "../../../../../environments/environment";
import { ClientDetailInfoComponent } from "./client-detail-info.component";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("ClientDetailInfoComponent password visibility & role guard", () => {
  let component: ClientDetailInfoComponent;
  let fixture: ComponentFixture<ClientDetailInfoComponent>;
  let store: Store;
  let snackbarSpy: jasmine.SpyObj<SnackBarService>;
  let clientServiceSpy: jasmine.SpyObj<ClientService>;
  let notificationServiceSpy: jasmine.SpyObj<NotificationService>;

  const adminToken = createTestJwt({ _id: "1", role: EClientRole.ADMIN });
  const trainerToken = createTestJwt({ _id: "2", role: EClientRole.TRAINER });

  const mockSelectedClient = {
    _id: "client-123",
    name: "Juan Perez",
    identifier: "juan@plusfit.uy",
  };

  beforeEach(async () => {
    snackbarSpy = jasmine.createSpyObj<SnackBarService>("SnackBarService", [
      "showError",
      "showSuccess",
    ]);
    clientServiceSpy = jasmine.createSpyObj<ClientService>("ClientService", ["getUserPassword"]);
    clientServiceSpy.getUserPassword.and.returnValue(
      of({ success: true, data: { password: "secret-password" } } as any),
    );
    notificationServiceSpy = jasmine.createSpyObj<NotificationService>("NotificationService", [
      "getClientLastContact",
    ]);
    notificationServiceSpy.getClientLastContact.and.returnValue(of(null));
    const authServiceSpy = jasmine.createSpyObj<AuthService>("AuthService", ["logoutFirebase"]);
    authServiceSpy.logoutFirebase.and.returnValue(Promise.resolve());
    const utilsSpy = jasmine.createSpyObj<UtilsService>("UtilsService", ["cleanStorage"], {
      isBrowser: true,
    });

    await TestBed.configureTestingModule({
      imports: [
        ClientDetailInfoComponent,
        NoopAnimationsModule,
        NgxsModule.forRoot([AuthState, ClientsState, NotificationsState]),
      ],
      providers: [
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: ClientService, useValue: clientServiceSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: UtilsService, useValue: utilsSpy },
        { provide: RoutineService, useValue: {} },
        { provide: ExerciseService, useValue: {} },
        { provide: PlansService, useValue: {} },
        { provide: NotificationService, useValue: notificationServiceSpy },
      ],
    }).compileComponents();

    store = TestBed.inject(Store);
    fixture = TestBed.createComponent(ClientDetailInfoComponent);
    component = fixture.componentInstance;
  });

  it("shows 'Ver Contraseña' button and allows Admin to toggle and request password", () => {
    store.reset({
      auth: {
        auth: { accessToken: adminToken, refreshToken: adminToken },
        loading: false,
        preferences: null,
      },
      clients: {
        selectedClient: mockSelectedClient,
      },
    });
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('[data-testid="view-password-button"]');
    expect(button).not.toBeNull();
    expect(button.textContent).toContain("Ver Contraseña");

    component.togglePasswordSection();
    fixture.detectChanges();
    expect(component.showPasswordSection).toBeTrue();
    expect(
      fixture.nativeElement.querySelector('[data-testid="view-password-section"]'),
    ).not.toBeNull();

    component.adminCodeForm.setValue({ adminCode: environment.adminPasswordCode });
    component.requestPassword();

    expect(clientServiceSpy.getUserPassword).toHaveBeenCalledWith(
      "client-123",
      environment.adminPasswordCode,
    );
  });

  it("hides 'Ver Contraseña' button/section and blocks togglePasswordSection and requestPassword for Trainer", () => {
    store.reset({
      auth: {
        auth: { accessToken: trainerToken, refreshToken: trainerToken },
        loading: false,
        preferences: null,
      },
      clients: {
        selectedClient: mockSelectedClient,
      },
    });
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="view-password-button"]'),
    ).toBeNull();

    component.togglePasswordSection();
    fixture.detectChanges();
    expect(component.showPasswordSection).toBeFalse();
    expect(
      fixture.nativeElement.querySelector('[data-testid="view-password-section"]'),
    ).toBeNull();
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      SECTION_ACCESS_DENIED_TITLE,
      SECTION_ACCESS_DENIED_MESSAGE,
    );

    snackbarSpy.showError.calls.reset();
    component.adminCodeForm.setValue({ adminCode: environment.adminPasswordCode });
    component.requestPassword();

    expect(clientServiceSpy.getUserPassword).not.toHaveBeenCalled();
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      SECTION_ACCESS_DENIED_TITLE,
      SECTION_ACCESS_DENIED_MESSAGE,
    );
  });

  for (const [role, token] of [
    ["Admin", adminToken],
    ["Trainer", trainerToken],
  ]) {
    it(`shows a campaign send as the last contact for ${role}`, () => {
      notificationServiceSpy.getClientLastContact.and.returnValue(
        of({ sentAt: "2027-01-02T15:00:00.000Z", reason: "Evento especial", sentByName: "Ana" } as any),
      );
      store.reset({
        auth: {
          auth: { accessToken: token, refreshToken: token },
          loading: false,
          preferences: null,
        },
        clients: { selectedClient: mockSelectedClient },
        notifications: { clientLastContact: null, clientLastContactLoading: false },
      });
      fixture.detectChanges();

      const card = fixture.nativeElement.querySelector('[data-testid="last-contact"]');
      expect(notificationServiceSpy.getClientLastContact).toHaveBeenCalledWith("client-123");
      expect(card.textContent).toContain("02/01/2027");
      expect(card.textContent).toContain("Evento especial · Ana");
    });
  }

  it("blocks direct GetUserPassword action dispatch in ClientsState for Trainer", (done) => {
    store.reset({
      auth: {
        auth: { accessToken: trainerToken, refreshToken: trainerToken },
        loading: false,
        preferences: null,
      },
      clients: {
        selectedClient: mockSelectedClient,
      },
    });

    store.dispatch(new GetUserPassword("client-123", environment.adminPasswordCode)).subscribe({
      next: () => done.fail("Expected Trainer GetUserPassword dispatch to be rejected"),
      error: () => {
        expect(clientServiceSpy.getUserPassword).not.toHaveBeenCalled();
        expect(store.selectSnapshot(ClientsState.getUserPassword)).toBeNull();
        expect(snackbarSpy.showError).toHaveBeenCalledWith(
          SECTION_ACCESS_DENIED_TITLE,
          SECTION_ACCESS_DENIED_MESSAGE,
        );
        done();
      },
    });
  });
});
