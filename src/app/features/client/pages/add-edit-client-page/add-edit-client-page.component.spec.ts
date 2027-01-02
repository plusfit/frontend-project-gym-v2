import { Location } from "@angular/common";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { ActivatedRoute, Router } from "@angular/router";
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
import { GetClientById } from "@features/client/state/clients.actions";
import { ClientsState } from "@features/client/state/clients.state";
import { ExerciseService } from "@features/exercises/services/exercise.service";
import { PlansService } from "@features/plans/services/plan.service";
import { PlansState } from "@features/plans/state/plan.state";
import { RoutineService } from "@features/routines/services/routine.service";
import { RoutineState } from "@features/routines/state/routine.state";
import { SubRoutineService } from "@features/sub-routines/services/sub-routine.service";
import { SubRoutinesState } from "@features/sub-routines/state/sub-routine.state";
import { Actions, NgxsModule, Store } from "@ngxs/store";
import { EMPTY, Subject, of } from "rxjs";
import { AddEditClientPageComponent } from "./add-edit-client-page.component";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("AddEditClientPageComponent role-based edit visibility and redirect", () => {
  let fixture: ComponentFixture<AddEditClientPageComponent>;
  let store: Store;
  let actions$: Subject<{ action: unknown; status: string }>;
  let routerSpy: jasmine.SpyObj<Router>;
  let snackbarSpy: jasmine.SpyObj<SnackBarService>;

  const adminToken = createTestJwt({ _id: "admin-1", role: EClientRole.ADMIN });
  const trainerToken = createTestJwt({ _id: "trainer-self", role: EClientRole.TRAINER });

  const baseClient = {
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

  function setupTestBed(routeId: string) {
    actions$ = new Subject<{ action: unknown; status: string }>();
    routerSpy = jasmine.createSpyObj<Router>("Router", ["navigate"]);
    snackbarSpy = jasmine.createSpyObj<SnackBarService>("SnackBarService", [
      "showError",
      "showSuccess",
      "showWarning",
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

    return TestBed.configureTestingModule({
      imports: [
        AddEditClientPageComponent,
        NoopAnimationsModule,
        NgxsModule.forRoot([AuthState, ClientsState, PlansState, RoutineState, SubRoutinesState]),
      ],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: () => routeId } },
            url: of([{ path: "clientes" }]),
          },
        },
        { provide: Router, useValue: routerSpy },
        { provide: Location, useValue: jasmine.createSpyObj("Location", ["back"]) },
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: MatDialog, useValue: jasmine.createSpyObj("MatDialog", ["open"]) },
        { provide: RecaptchaService, useValue: recaptchaSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: UtilsService, useValue: utilsSpy },
        { provide: ClientService, useValue: {} },
        { provide: RoutineService, useValue: {} },
        { provide: ExerciseService, useValue: {} },
        { provide: PlansService, useValue: {} },
        { provide: SubRoutineService, useValue: {} },
        { provide: Actions, useValue: actions$.asObservable() },
      ],
    }).compileComponents();
  }

  function renderPage(actorToken: string, targetId: string, targetRole: EClientRole) {
    store = TestBed.inject(Store);
    spyOn(store, "dispatch").and.returnValue(EMPTY);

    store.reset({
      auth: {
        auth: { accessToken: actorToken, refreshToken: actorToken },
        loading: false,
        preferences: null,
      },
      clients: {
        selectedClient: {
          ...baseClient,
          _id: targetId,
          role: targetRole,
        },
      },
      plans: {
        plans: [],
        selectedPlan: { _id: "plan-1", name: "Plan Mensual", defaultRoutine: "routine-1" },
        loading: false,
      },
      routine: {
        routines: [],
        selectedRoutine: null,
        loading: false,
      },
      subRoutines: {
        subRoutines: [],
        loading: false,
      },
    });

    fixture = TestBed.createComponent(AddEditClientPageComponent);
    fixture.detectChanges();
    actions$.next({ action: new GetClientById(targetId), status: "SUCCESSFUL" });
    fixture.detectChanges();
  }

  it("hides edit form and Rutina tab and redirects to /clientes when Trainer opens another Trainer", async () => {
    await setupTestBed("trainer-other");
    renderPage(trainerToken, "trainer-other", EClientRole.TRAINER);

    expect(fixture.nativeElement.querySelector("app-client-form")).toBeNull();
    expect(fixture.nativeElement.querySelector("mat-tab-group")).toBeNull();
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      SECTION_ACCESS_DENIED_TITLE,
      SECTION_ACCESS_DENIED_MESSAGE,
    );
    expect(routerSpy.navigate).toHaveBeenCalledWith(["/clientes"]);
  });

  it("hides edit form and Rutina tab and redirects to /clientes when Trainer opens an Admin", async () => {
    await setupTestBed("admin-1");
    renderPage(trainerToken, "admin-1", EClientRole.ADMIN);

    expect(fixture.nativeElement.querySelector("app-client-form")).toBeNull();
    expect(fixture.nativeElement.querySelector("mat-tab-group")).toBeNull();
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      SECTION_ACCESS_DENIED_TITLE,
      SECTION_ACCESS_DENIED_MESSAGE,
    );
    expect(routerSpy.navigate).toHaveBeenCalledWith(["/clientes"]);
  });

  it("renders edit form and Rutina tab when Trainer opens their own profile", async () => {
    await setupTestBed("trainer-self");
    renderPage(trainerToken, "trainer-self", EClientRole.TRAINER);

    expect(fixture.nativeElement.querySelector("app-client-form")).not.toBeNull();
    expect(fixture.nativeElement.querySelector("mat-tab-group")).not.toBeNull();
    expect(routerSpy.navigate).not.toHaveBeenCalled();
  });

  it("renders edit form and Rutina tab when Admin opens a Trainer profile", async () => {
    await setupTestBed("trainer-other");
    renderPage(adminToken, "trainer-other", EClientRole.TRAINER);

    expect(fixture.nativeElement.querySelector("app-client-form")).not.toBeNull();
    expect(fixture.nativeElement.querySelector("mat-tab-group")).not.toBeNull();
    expect(routerSpy.navigate).not.toHaveBeenCalled();
  });
});
