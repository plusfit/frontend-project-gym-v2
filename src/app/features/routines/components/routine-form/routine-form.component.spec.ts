import { Location } from "@angular/common";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { ActivatedRoute } from "@angular/router";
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
import { ClientsState } from "@features/client/state/clients.state";
import { ExerciseService } from "@features/exercises/services/exercise.service";
import { PlansService } from "@features/plans/services/plan.service";
import { RoutineService } from "@features/routines/services/routine.service";
import { UpdateRoutine } from "@features/routines/state/routine.actions";
import { RoutineState } from "@features/routines/state/routine.state";
import { SubRoutineService } from "@features/sub-routines/services/sub-routine.service";
import { SubRoutinesState } from "@features/sub-routines/state/sub-routine.state";
import { NgxsModule, Store } from "@ngxs/store";
import { EMPTY, of } from "rxjs";
import { RoutineFormComponent } from "./routine-form.component";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("RoutineFormComponent role-based client routine editing", () => {
  let fixture: ComponentFixture<RoutineFormComponent>;
  let component: RoutineFormComponent;
  let store: Store;
  let snackbarSpy: jasmine.SpyObj<SnackBarService>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let dispatchSpy: jasmine.Spy;

  const adminToken = createTestJwt({ _id: "admin-1", role: EClientRole.ADMIN });
  const trainerToken = createTestJwt({ _id: "trainer-self", role: EClientRole.TRAINER });

  function configure(routePrefix: "clientes" | "rutinas", routeId: string) {
    snackbarSpy = jasmine.createSpyObj<SnackBarService>("SnackBarService", [
      "showError",
      "showSuccess",
      "showWarning",
    ]);
    dialogSpy = jasmine.createSpyObj<MatDialog>("MatDialog", ["open"]);
    const authServiceSpy = jasmine.createSpyObj<AuthService>("AuthService", ["logoutFirebase"]);
    authServiceSpy.logoutFirebase.and.returnValue(Promise.resolve());
    const utilsSpy = jasmine.createSpyObj<UtilsService>("UtilsService", ["cleanStorage"], {
      isBrowser: true,
    });

    return TestBed.configureTestingModule({
      imports: [
        RoutineFormComponent,
        NoopAnimationsModule,
        NgxsModule.forRoot([AuthState, ClientsState, RoutineState, SubRoutinesState]),
      ],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            url: of([{ path: routePrefix }]),
            snapshot: { paramMap: { get: () => routeId } },
          },
        },
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: Location, useValue: jasmine.createSpyObj("Location", ["back"]) },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: UtilsService, useValue: utilsSpy },
        { provide: ClientService, useValue: {} },
        { provide: RoutineService, useValue: {} },
        { provide: ExerciseService, useValue: {} },
        { provide: PlansService, useValue: {} },
        { provide: SubRoutineService, useValue: {} },
      ],
    }).compileComponents();
  }

  function mountRoutineForm(actorToken: string, targetId: string, targetRole: EClientRole) {
    store = TestBed.inject(Store);
    dispatchSpy = spyOn(store, "dispatch").and.returnValue(EMPTY);

    store.reset({
      auth: {
        auth: { accessToken: actorToken, refreshToken: actorToken },
        loading: false,
        preferences: null,
      },
      clients: {
        selectedClient: {
          _id: targetId,
          role: targetRole,
          routineId: "routine-1",
        },
        selectedClientRoutine: {
          _id: "routine-1",
          name: "Rutina Base",
          description: "Desc",
          subRoutines: [{ _id: "sub-1", name: "Dia 1" }],
        },
      },
      routine: {
        selectedRoutine: {
          _id: "routine-1",
          name: "Rutina Base",
          description: "Desc",
          subRoutines: [{ _id: "sub-1", name: "Dia 1" }],
        },
      },
      subRoutines: {
        loading: false,
      },
    });

    fixture = TestBed.createComponent(RoutineFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    fixture.componentRef.setInput("isEdit", true);
    fixture.detectChanges();
    component.routine = {
      _id: "routine-1",
      name: "Rutina Base",
      description: "Desc",
      subRoutines: [{ _id: "sub-1", name: "Dia 1" }],
    } as any;
    component.selectedSubroutines = [{ _id: "sub-1", name: "Dia 1" }];
    component.routineForm.patchValue({ name: "Rutina Base", description: "Desc" });
    dispatchSpy.calls.reset();
    snackbarSpy.showError.calls.reset();
  }

  it("hides Agregar Subrutina and Guardar buttons in DOM and blocks save when Trainer opens another Trainer client routine", async () => {
    await configure("clientes", "trainer-other");
    mountRoutineForm(trainerToken, "trainer-other", EClientRole.TRAINER);

    const buttonsText = Array.from(fixture.nativeElement.querySelectorAll("button")).map(
      (b: any) => b.textContent.replace(/\s+/g, " ").trim(),
    );

    expect(buttonsText.some((t) => t.includes("Agregar Subrutina"))).toBeFalse();
    expect(buttonsText.some((t) => t.includes("Guardar"))).toBeFalse();

    component.save();
    expect(dispatchSpy).not.toHaveBeenCalledWith(jasmine.any(UpdateRoutine));
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      SECTION_ACCESS_DENIED_TITLE,
      SECTION_ACCESS_DENIED_MESSAGE,
    );
  });

  it("hides Agregar Subrutina and Guardar buttons in DOM when Trainer opens an Admin client routine", async () => {
    await configure("clientes", "admin-1");
    mountRoutineForm(trainerToken, "admin-1", EClientRole.ADMIN);

    const buttonsText = Array.from(fixture.nativeElement.querySelectorAll("button")).map(
      (b: any) => b.textContent.replace(/\s+/g, " ").trim(),
    );

    expect(buttonsText.some((t) => t.includes("Agregar Subrutina"))).toBeFalse();
    expect(buttonsText.some((t) => t.includes("Guardar"))).toBeFalse();
  });

  it("shows Agregar Subrutina and Guardar buttons when Trainer edits own profile routine or a User routine", async () => {
    await configure("clientes", "trainer-self");
    mountRoutineForm(trainerToken, "trainer-self", EClientRole.TRAINER);

    const buttonsText = Array.from(fixture.nativeElement.querySelectorAll("button")).map(
      (b: any) => b.textContent.replace(/\s+/g, " ").trim(),
    );

    expect(buttonsText.some((t) => t.includes("Agregar Subrutina"))).toBeTrue();
    expect(buttonsText.some((t) => t.includes("Guardar"))).toBeTrue();
  });

  it("shows Agregar Subrutina and Guardar buttons when Admin edits any client routine", async () => {
    await configure("clientes", "trainer-other");
    mountRoutineForm(adminToken, "trainer-other", EClientRole.TRAINER);

    const buttonsText = Array.from(fixture.nativeElement.querySelectorAll("button")).map(
      (b: any) => b.textContent.replace(/\s+/g, " ").trim(),
    );

    expect(buttonsText.some((t) => t.includes("Agregar Subrutina"))).toBeTrue();
    expect(buttonsText.some((t) => t.includes("Guardar"))).toBeTrue();
  });

  it("shows Agregar Subrutina and Guardar buttons when Trainer edits a general routine at /rutinas/:id", async () => {
    await configure("rutinas", "routine-1");
    mountRoutineForm(trainerToken, "admin-1", EClientRole.ADMIN);

    const buttonsText = Array.from(fixture.nativeElement.querySelectorAll("button")).map(
      (b: any) => b.textContent.replace(/\s+/g, " ").trim(),
    );

    expect(buttonsText.some((t) => t.includes("Agregar Subrutina"))).toBeTrue();
    expect(buttonsText.some((t) => t.includes("Guardar"))).toBeTrue();
  });
});
