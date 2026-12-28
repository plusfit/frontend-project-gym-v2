import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from "@angular/material/dialog";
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
import { ScheduleService } from "@features/schedule/services/schedule.service";
import { DeleteClient } from "@features/schedule/state/schedule.actions";
import { ScheduleState } from "@features/schedule/state/schedule.state";
import { Actions, NgxsModule, Store } from "@ngxs/store";
import { EMPTY } from "rxjs";
import { ScheduleFormComponent } from "./schedule-form.component";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("ScheduleFormComponent role-based remove client visibility", () => {
  let fixture: ComponentFixture<ScheduleFormComponent>;
  let component: ScheduleFormComponent;
  let store: Store;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackbarSpy: jasmine.SpyObj<SnackBarService>;
  let dispatchSpy: jasmine.Spy;

  const adminToken = createTestJwt({ _id: "admin-1", role: EClientRole.ADMIN });
  const trainerToken = createTestJwt({ _id: "trainer-self", role: EClientRole.TRAINER });

  const enrolledClients = [
    {
      _id: "user-1",
      email: "cliente@plusfit.uy",
      role: EClientRole.CLIENT,
      userInfo: { name: "Cliente Uno" },
    },
    {
      _id: "trainer-self",
      email: "mi-perfil@plusfit.uy",
      role: EClientRole.TRAINER,
      userInfo: { name: "Mi Perfil Entrenador" },
    },
    {
      _id: "trainer-other",
      email: "otro-trainer@plusfit.uy",
      role: EClientRole.TRAINER,
      userInfo: { name: "Otro Entrenador" },
    },
    {
      _id: "admin-1",
      email: "admin@plusfit.uy",
      role: EClientRole.ADMIN,
      userInfo: { name: "Admin Principal" },
    },
  ];

  const dialogData = {
    title: "Lunes 09:00",
    day: {
      name: "Lunes",
      hour: {
        _id: "hour-1",
        startTime: "09:00",
        endTime: "10:00",
        maxCount: 10,
        clients: enrolledClients.map((c) => c._id),
      },
    },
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

    await TestBed.configureTestingModule({
      imports: [
        ScheduleFormComponent,
        NoopAnimationsModule,
        NgxsModule.forRoot([AuthState, ScheduleState]),
      ],
      providers: [
        { provide: MatDialog, useValue: dialogSpy },
        { provide: MatDialogRef, useValue: jasmine.createSpyObj("MatDialogRef", ["close"]) },
        { provide: MAT_DIALOG_DATA, useValue: dialogData },
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: UtilsService, useValue: utilsSpy },
        { provide: ScheduleService, useValue: {} },
        { provide: Actions, useValue: EMPTY },
      ],
    }).compileComponents();

    store = TestBed.inject(Store);
    dispatchSpy = spyOn(store, "dispatch").and.returnValue(EMPTY);
  });

  function renderScheduleModal(token: string) {
    store.reset({
      auth: {
        auth: { accessToken: token, refreshToken: token },
        loading: false,
        preferences: null,
      },
      schedule: {
        schedule: null,
        clients: enrolledClients,
        maxCount: 10,
        clientsAssignable: [],
        selectedClient: null,
        loadingAssignable: false,
        loadingHour: false,
        loading: false,
        disabledDays: [],
      },
    });

    fixture = TestBed.createComponent(ScheduleFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    dispatchSpy.calls.reset();
    dialogSpy.open.calls.reset();
    snackbarSpy.showError.calls.reset();
  }

  function getClientRowsWithDeleteState(): Array<{ text: string; hasDeleteButton: boolean }> {
    const rows = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="schedule-client-row"]'),
    ) as HTMLElement[];

    if (rows.length > 0) {
      return rows.map((row) => ({
        text: row.textContent?.replace(/\s+/g, " ").trim() ?? "",
        hasDeleteButton: Boolean(row.querySelector('button[title="Eliminar cliente"]')),
      }));
    }

    // Fallback before data-testid is added: inspect rendered cards inside the client list container
    const fallbackRows = Array.from(
      fixture.nativeElement.querySelectorAll(".space-y-3 > div"),
    ) as HTMLElement[];
    return fallbackRows.map((row) => ({
      text: row.textContent?.replace(/\s+/g, " ").trim() ?? "",
      hasDeleteButton: Boolean(row.querySelector('button[title="Eliminar cliente"]')),
    }));
  }

  it("shows remove button for every enrolled client when logged in as Admin", () => {
    renderScheduleModal(adminToken);

    const rows = getClientRowsWithDeleteState();
    expect(rows.length).toBe(4);
    expect(rows.every((row) => row.hasDeleteButton)).toBeTrue();
  });

  it("hides remove button in DOM for other Trainers and Admins while keeping it for Users and own account when logged in as Trainer", () => {
    renderScheduleModal(trainerToken);

    const rows = getClientRowsWithDeleteState();
    expect(rows.length).toBe(4);

    const userRow = rows.find((r) => r.text.includes("Cliente Uno"));
    const ownRow = rows.find((r) => r.text.includes("Mi Perfil Entrenador"));
    const otherTrainerRow = rows.find((r) => r.text.includes("Otro Entrenador"));
    const adminRow = rows.find((r) => r.text.includes("Admin Principal"));

    expect(userRow?.hasDeleteButton).toBeTrue();
    expect(ownRow?.hasDeleteButton).toBeTrue();
    expect(otherTrainerRow?.hasDeleteButton).toBeFalse();
    expect(adminRow?.hasDeleteButton).toBeFalse();
  });

  it("blocks removeClient in TS when a Trainer attempts to remove another Trainer or Admin", () => {
    renderScheduleModal(trainerToken);

    component.removeClient("trainer-other", "otro-trainer@plusfit.uy");
    component.removeClient("admin-1", "admin@plusfit.uy");

    expect(dialogSpy.open).not.toHaveBeenCalled();
    expect(dispatchSpy).not.toHaveBeenCalledWith(jasmine.any(DeleteClient));
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      SECTION_ACCESS_DENIED_TITLE,
      SECTION_ACCESS_DENIED_MESSAGE,
    );
  });
});
