import { OverlayContainer } from "@angular/cdk/overlay";
import { Location } from "@angular/common";
import { HttpErrorResponse } from "@angular/common/http";
import { EventEmitter } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { Router } from "@angular/router";
import { EClientRole } from "@core/enums/client-role.enum";
import { RecaptchaService } from "@core/services/recaptcha.service";
import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import {
  SECTION_ACCESS_DENIED_MESSAGE,
  SECTION_ACCESS_DENIED_TITLE,
} from "@core/utilities/jwt-role.helper";
import { AuthService } from "@features/auth/services/auth.service";
import { AuthState } from "@features/auth/state/auth.state";
import { ClientService } from "@features/client/services/client.service";
import { UpdateClient } from "@features/client/state/clients.actions";
import { ClientsState } from "@features/client/state/clients.state";
import { ExerciseService } from "@features/exercises/services/exercise.service";
import { PlansService } from "@features/plans/services/plan.service";
import { PlansState } from "@features/plans/state/plan.state";
import { RoutineService } from "@features/routines/services/routine.service";
import { Actions, NgxsModule, Store } from "@ngxs/store";
import { EMPTY, Subject, of, throwError } from "rxjs";
import { ClientFormComponent } from "./client-form.component";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("ClientFormComponent edit permissions (Trainer own profile vs staff vs User)", () => {
  let fixture: ComponentFixture<ClientFormComponent>;
  let component: ClientFormComponent;
  let store: Store;
  let overlayContainer: OverlayContainer;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackbarSpy: jasmine.SpyObj<SnackBarService>;
  let dispatchSpy: jasmine.Spy;

  const trainerToken = createTestJwt({ _id: "trainer-self", role: EClientRole.TRAINER });
  const adminToken = createTestJwt({ _id: "admin-1", role: EClientRole.ADMIN });

  const baseClientData = {
    name: "Perfil Test",
    identifier: "perfil@plusfit.uy",
    phone: "099123456",
    address: "Av. Principal 1234",
    dateBirthday: "1990-05-10",
    medicalSociety: "Asociacion",
    sex: "male",
    bloodPressure: "normal",
    cardiacHistory: "false",
    surgicalHistory: "false",
    historyofPathologicalLesions: "false",
    respiratoryHistory: "false",
    CI: "12345678",
    planId: "plan-1",
    availableDays: 10,
  };

  beforeEach(async () => {
    dialogSpy = jasmine.createSpyObj<MatDialog>("MatDialog", ["open"]);
    snackbarSpy = jasmine.createSpyObj<SnackBarService>("SnackBarService", [
      "showError",
      "showSuccess",
    ]);
    const authServiceSpy = jasmine.createSpyObj<AuthService>("AuthService", ["logoutFirebase"]);
    authServiceSpy.logoutFirebase.and.returnValue(Promise.resolve());
    const utilsSpy = jasmine.createSpyObj<UtilsService>("UtilsService", ["cleanStorage"], {
      isBrowser: true,
    });
    const recaptchaSpy = jasmine.createSpyObj<RecaptchaService>("RecaptchaService", [
      "executeRecaptcha",
    ]);
    recaptchaSpy.executeRecaptcha.and.returnValue(of("token"));

    await TestBed.configureTestingModule({
      imports: [
        ClientFormComponent,
        NoopAnimationsModule,
        NgxsModule.forRoot([AuthState, ClientsState, PlansState]),
      ],
      providers: [
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: Router, useValue: jasmine.createSpyObj("Router", ["navigate"]) },
        { provide: Location, useValue: jasmine.createSpyObj("Location", ["back"]) },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: RecaptchaService, useValue: recaptchaSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: UtilsService, useValue: utilsSpy },
        { provide: ClientService, useValue: {} },
        { provide: RoutineService, useValue: {} },
        { provide: ExerciseService, useValue: {} },
        { provide: PlansService, useValue: {} },
        { provide: Actions, useValue: EMPTY },
      ],
    }).compileComponents();

    store = TestBed.inject(Store);
    overlayContainer = TestBed.inject(OverlayContainer);
    dispatchSpy = spyOn(store, "dispatch").and.returnValue(EMPTY);
  });

  afterEach(() => {
    overlayContainer.getContainerElement().innerHTML = "";
  });

  function mountCreateForm(actorToken: string) {
    store.reset({
      auth: {
        auth: { accessToken: actorToken, refreshToken: actorToken },
        loading: false,
        preferences: null,
      },
      clients: {
        selectedClient: null,
      },
      plans: {
        plans: [],
        selectedPlan: null,
        loading: false,
      },
    });

    fixture = TestBed.createComponent(ClientFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    dispatchSpy.calls.reset();
    dialogSpy.open.calls.reset();
    snackbarSpy.showError.calls.reset();
  }

  function openRoleSelectOptions(): string[] {
    const roleField: HTMLElement | null = fixture.nativeElement.querySelector(
      '[data-testid="client-role-field"]',
    );
    const trigger: HTMLElement | null = roleField?.querySelector(".mat-mdc-select-trigger") ?? null;
    trigger?.click();
    fixture.detectChanges();
    return Array.from(
      overlayContainer.getContainerElement().querySelectorAll("mat-option"),
    ).map((el) => el.textContent?.trim() ?? "");
  }

  function mockConfirmDialog(confirmResult: boolean) {
    const confirmEmitter = new EventEmitter<boolean>();
    const afterClosed$ = new Subject<void>();
    dialogSpy.open.and.returnValue({
      componentInstance: { confirm: confirmEmitter },
      afterClosed: () => afterClosed$.asObservable(),
    } as any);
    return {
      emitConfirm: () => {
        confirmEmitter.emit(confirmResult);
        afterClosed$.next();
        afterClosed$.complete();
      },
    };
  }

  function mountEditForm(actorToken: string, targetId: string, targetRole: EClientRole) {
    store.reset({
      auth: {
        auth: { accessToken: actorToken, refreshToken: actorToken },
        loading: false,
        preferences: null,
      },
      clients: {
        selectedClient: {
          ...baseClientData,
          _id: targetId,
          role: targetRole,
        },
      },
      plans: {
        plans: [],
        selectedPlan: { _id: "plan-1", name: "Plan Mensual" },
        loading: false,
      },
    });

    fixture = TestBed.createComponent(ClientFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    fixture.componentRef.setInput("isEdit", true);
    fixture.componentRef.setInput("id", targetId);
    fixture.detectChanges();
    component.selectedPlan = { _id: "plan-1", name: "Plan Mensual" } as any;
    component.clientForm.get("plan")?.setValue("Plan Mensual");
    dispatchSpy.calls.reset();
    snackbarSpy.showError.calls.reset();
  }

  it("keeps the edit form enabled and renders Save and Available Days controls when a Trainer edits their own profile", () => {
    mountEditForm(trainerToken, "trainer-self", EClientRole.TRAINER);

    expect(component.clientForm.get("name")?.enabled).toBeTrue();
    expect(component.clientForm.get("phone")?.enabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('button[type="submit"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain("Gestionar Días Disponibles");

    component.registerClient();

    expect(snackbarSpy.showError).not.toHaveBeenCalled();
    expect(dispatchSpy).toHaveBeenCalledWith(jasmine.any(UpdateClient));
  });

  it("keeps the edit form enabled and allows submit when a Trainer edits a User account", () => {
    mountEditForm(trainerToken, "user-1", EClientRole.CLIENT);

    expect(component.clientForm.get("name")?.enabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('button[type="submit"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain("Gestionar Días Disponibles");

    component.registerClient();

    expect(snackbarSpy.showError).not.toHaveBeenCalled();
    expect(dispatchSpy).toHaveBeenCalledWith(jasmine.any(UpdateClient));
  });

  it("hides Save and Available Days controls in DOM and blocks submit when a Trainer opens another Trainer profile", () => {
    mountEditForm(trainerToken, "trainer-other", EClientRole.TRAINER);

    expect(component.clientForm.disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('button[type="submit"]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain("Gestionar Días Disponibles");

    component.registerClient();

    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      SECTION_ACCESS_DENIED_TITLE,
      SECTION_ACCESS_DENIED_MESSAGE,
    );
  });

  it("hides Save and Available Days controls in DOM and blocks submit when a Trainer opens an Admin profile", () => {
    mountEditForm(trainerToken, "admin-1", EClientRole.ADMIN);

    expect(component.clientForm.disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('button[type="submit"]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain("Gestionar Días Disponibles");

    component.registerClient();

    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      SECTION_ACCESS_DENIED_TITLE,
      SECTION_ACCESS_DENIED_MESSAGE,
    );
  });

  it("allows an Admin to edit a Trainer profile and renders Save and Available Days controls", () => {
    mountEditForm(adminToken, "trainer-other", EClientRole.TRAINER);

    expect(component.clientForm.get("name")?.enabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('button[type="submit"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain("Gestionar Días Disponibles");

    component.registerClient();

    expect(snackbarSpy.showError).not.toHaveBeenCalled();
    expect(dispatchSpy).toHaveBeenCalledWith(jasmine.any(UpdateClient));
  });

  describe("role field visibility and confirmation flow", () => {
    it("does not render any role field on the create form for Admin or Trainer", () => {
      mountCreateForm(adminToken);
      expect(fixture.nativeElement.querySelector('[data-testid="client-role-field"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="client-role-readonly"]')).toBeNull();

      mountCreateForm(trainerToken);
      expect(fixture.nativeElement.querySelector('[data-testid="client-role-field"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="client-role-readonly"]')).toBeNull();
    });

    it("renders editable Rol select with only Cliente and Entrenador (never Administrador) when Admin edits a User or Trainer", () => {
      mountEditForm(adminToken, "user-1", EClientRole.CLIENT);

      const roleField = fixture.nativeElement.querySelector('[data-testid="client-role-field"]');
      expect(roleField).not.toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="client-role-readonly"]')).toBeNull();

      const options = openRoleSelectOptions();
      expect(options).toEqual(["Cliente", "Entrenador"]);
      expect(options).not.toContain("Administrador");

      overlayContainer.getContainerElement().innerHTML = "";
      mountEditForm(adminToken, "trainer-other", EClientRole.TRAINER);
      expect(fixture.nativeElement.querySelector('[data-testid="client-role-field"]')).not.toBeNull();
      const trainerOptions = openRoleSelectOptions();
      expect(trainerOptions).toEqual(["Cliente", "Entrenador"]);
    });

    it("shows role as read-only text (no editable select) when Admin edits another Admin or own account", () => {
      mountEditForm(adminToken, "admin-other", EClientRole.ADMIN);

      expect(fixture.nativeElement.querySelector('[data-testid="client-role-field"]')).toBeNull();
      const readOnlyEl = fixture.nativeElement.querySelector('[data-testid="client-role-readonly"]');
      expect(readOnlyEl).not.toBeNull();
      expect(readOnlyEl.textContent).toContain("Administrador");

      mountEditForm(adminToken, "admin-1", EClientRole.ADMIN);
      expect(fixture.nativeElement.querySelector('[data-testid="client-role-field"]')).toBeNull();
      const ownReadOnlyEl = fixture.nativeElement.querySelector(
        '[data-testid="client-role-readonly"]',
      );
      expect(ownReadOnlyEl).not.toBeNull();
      expect(ownReadOnlyEl.textContent).toContain("Administrador");
    });

    it("hides role field completely for Trainer and never sends role on Trainer save", () => {
      mountEditForm(trainerToken, "user-1", EClientRole.CLIENT);

      expect(fixture.nativeElement.querySelector('[data-testid="client-role-field"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="client-role-readonly"]')).toBeNull();

      component.clientForm.get("role")?.setValue(EClientRole.TRAINER);
      component.registerClient();

      expect(dialogSpy.open).not.toHaveBeenCalled();
      expect(dispatchSpy).toHaveBeenCalledWith(jasmine.any(UpdateClient));
      const action = dispatchSpy.calls.mostRecent().args[0] as any;
      expect(action.role).toBeUndefined();
    });

    it("saves without confirmation dialog and without role when Admin does not change the role", () => {
      mountEditForm(adminToken, "user-1", EClientRole.CLIENT);

      component.registerClient();

      expect(dialogSpy.open).not.toHaveBeenCalled();
      expect(dispatchSpy).toHaveBeenCalledWith(jasmine.any(UpdateClient));
      const action = dispatchSpy.calls.mostRecent().args[0] as any;
      expect(action.role).toBeUndefined();
    });

    it("asks for confirmation when Admin promotes User to Trainer, cancels cleanly, and sends role only when confirmed", () => {
      mountEditForm(adminToken, "user-1", EClientRole.CLIENT);
      component.clientForm.get("role")?.setValue(EClientRole.TRAINER);

      const cancelDialog = mockConfirmDialog(false);
      component.registerClient();

      expect(dialogSpy.open).toHaveBeenCalled();
      const dialogConfig = dialogSpy.open.calls.mostRecent().args[1] as any;
      expect(dialogConfig.data.contentMessage).toContain("panel");
      expect(dialogConfig.data.contentMessage).toContain("gestionar clientes");
      expect(dialogConfig.data.contentMessage.toLowerCase()).toContain("sesión");

      cancelDialog.emitConfirm();
      expect(dispatchSpy).not.toHaveBeenCalled();
      expect(component.clientForm.get("role")?.value).toBe(EClientRole.TRAINER);

      dialogSpy.open.calls.reset();
      const confirmDialog = mockConfirmDialog(true);
      component.registerClient();
      confirmDialog.emitConfirm();

      expect(dispatchSpy).toHaveBeenCalledWith(jasmine.any(UpdateClient));
      const action = dispatchSpy.calls.mostRecent().args[0] as any;
      expect(action.role).toBe(EClientRole.TRAINER);
    });

    it("asks for confirmation with demotion warning when Admin demotes Trainer to User and sends User role on confirm", () => {
      mountEditForm(adminToken, "trainer-other", EClientRole.TRAINER);
      component.clientForm.get("role")?.setValue(EClientRole.CLIENT);

      const confirmDialog = mockConfirmDialog(true);
      component.registerClient();

      expect(dialogSpy.open).toHaveBeenCalled();
      const dialogConfig = dialogSpy.open.calls.mostRecent().args[1] as any;
      expect(dialogConfig.data.contentMessage.toLowerCase()).toContain("perderá");
      expect(dialogConfig.data.contentMessage.toLowerCase()).toContain("sesión");

      confirmDialog.emitConfirm();
      expect(dispatchSpy).toHaveBeenCalledWith(jasmine.any(UpdateClient));
      const action = dispatchSpy.calls.mostRecent().args[0] as any;
      expect(action.role).toBe(EClientRole.CLIENT);
    });

    it("shows error and reverts the role control in the form when UpdateClient fails", () => {
      mountEditForm(adminToken, "user-1", EClientRole.CLIENT);
      component.clientForm.get("role")?.setValue(EClientRole.TRAINER);

      dispatchSpy.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 403,
              error: { message: "No puedes cambiar tu propio rol" },
            }),
        ),
      );

      const confirmDialog = mockConfirmDialog(true);
      component.registerClient();
      confirmDialog.emitConfirm();

      expect(snackbarSpy.showError).toHaveBeenCalledWith(
        "Error",
        "No puedes cambiar tu propio rol",
      );
      expect(component.clientForm.get("role")?.value).toBe(EClientRole.CLIENT);
    });
  });
});
