import { OverlayContainer } from "@angular/cdk/overlay";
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
import { ClientService } from "@features/client/services/client.service";
import { ClientsState } from "@features/client/state/clients.state";
import { ExerciseService } from "@features/exercises/services/exercise.service";
import { PlansService } from "@features/plans/services/plan.service";
import { RoutineService } from "@features/routines/services/routine.service";
import { Actions, NgxsModule, Store } from "@ngxs/store";
import { EMPTY } from "rxjs";
import { ClientPageComponent } from "./client-page.component";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("ClientPageComponent role-based payment and staff management controls", () => {
  let fixture: ComponentFixture<ClientPageComponent>;
  let component: ClientPageComponent;
  let store: Store;
  let overlayContainer: OverlayContainer;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackbarSpy: jasmine.SpyObj<SnackBarService>;
  let routerSpy: jasmine.SpyObj<Router>;

  const adminToken = createTestJwt({ _id: "1", role: EClientRole.ADMIN });
  const trainerToken = createTestJwt({ _id: "2", role: EClientRole.TRAINER });

  const sampleRows = [
    {
      _id: "user-1",
      id: "user-1",
      email: "cliente@plusfit.uy",
      role: EClientRole.CLIENT,
      disabled: false,
      availableDays: 5,
      userInfo: { name: "Cliente Uno", CI: "12345678" },
    },
    {
      _id: "trainer-2",
      id: "trainer-2",
      email: "otro-trainer@plusfit.uy",
      role: EClientRole.TRAINER,
      disabled: false,
      availableDays: 0,
      userInfo: { name: "Otro Entrenador", CI: "22345678" },
    },
    {
      _id: "admin-1",
      id: "admin-1",
      email: "admin@plusfit.uy",
      role: EClientRole.ADMIN,
      disabled: false,
      availableDays: 0,
      userInfo: { name: "Admin Principal", CI: "32345678" },
    },
  ];

  beforeEach(async () => {
    dialogSpy = jasmine.createSpyObj<MatDialog>("MatDialog", ["open"]);
    snackbarSpy = jasmine.createSpyObj<SnackBarService>("SnackBarService", [
      "showError",
      "showSuccess",
    ]);
    routerSpy = jasmine.createSpyObj<Router>("Router", ["navigate"]);
    const authServiceSpy = jasmine.createSpyObj<AuthService>("AuthService", ["logoutFirebase"]);
    authServiceSpy.logoutFirebase.and.returnValue(Promise.resolve());
    const utilsSpy = jasmine.createSpyObj<UtilsService>("UtilsService", ["cleanStorage"], {
      isBrowser: true,
    });

    await TestBed.configureTestingModule({
      imports: [
        ClientPageComponent,
        NoopAnimationsModule,
        NgxsModule.forRoot([AuthState, ClientsState]),
      ],
      providers: [
        { provide: MatDialog, useValue: dialogSpy },
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: Router, useValue: routerSpy },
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
    spyOn(store, "dispatch").and.returnValue(EMPTY);
  });

  afterEach(() => {
    overlayContainer.getContainerElement().innerHTML = "";
  });

  function renderPage(token: string, rows = sampleRows) {
    store.reset({
      auth: {
        auth: { accessToken: token, refreshToken: token },
        loading: false,
        preferences: null,
      },
      clients: {
        clients: rows,
        total: rows.length,
        loading: false,
      },
    });

    fixture = TestBed.createComponent(ClientPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function openFilterOptions(): string[] {
    const trigger: HTMLElement | null = fixture.nativeElement.querySelector(".mat-mdc-select-trigger");
    trigger?.click();
    fixture.detectChanges();
    const options = Array.from(
      overlayContainer.getContainerElement().querySelectorAll("mat-option"),
    ).map((el) => el.textContent?.trim() ?? "");
    return options;
  }

  function openRowActionsMenu(rowIndex: number): string[] {
    const triggers = fixture.nativeElement.querySelectorAll('button[title="actions"]');
    (triggers[rowIndex] as HTMLElement)?.click();
    fixture.detectChanges();
    return Array.from(
      overlayContainer.getContainerElement().querySelectorAll("button[mat-menu-item]"),
    ).map((el) => el.textContent?.trim() ?? "");
  }

  it("renders payment column, add-payment menu item, and overdue filter in DOM for Admin", () => {
    renderPage(adminToken);

    const headerTexts = Array.from(
      fixture.nativeElement.querySelectorAll("th"),
    ).map((th: any) => th.textContent.replace(/\s+/g, " ").trim().toLowerCase());
    expect(headerTexts).toContain("estado de pago");

    const filterOptions = openFilterOptions();
    expect(filterOptions).toContain("Atrasados");

    overlayContainer.getContainerElement().innerHTML = "";
    const userRowActions = openRowActionsMenu(0);
    expect(userRowActions).toContain("Agregar Pago");
    expect(userRowActions).toContain("Editar");
    expect(userRowActions).toContain("Deshabilitar");
    expect(userRowActions).toContain("Borrar");
  });

  it("hides payment column, add-payment menu item, and overdue filter in DOM for Trainer", () => {
    renderPage(trainerToken);

    const headerTexts = Array.from(
      fixture.nativeElement.querySelectorAll("th"),
    ).map((th: any) => th.textContent.replace(/\s+/g, " ").trim().toLowerCase());
    expect(headerTexts).not.toContain("estado de pago");

    const filterOptions = openFilterOptions();
    expect(filterOptions).not.toContain("Atrasados");
    expect(filterOptions).toContain("Todos");
    expect(filterOptions).toContain("Sin Plan");
    expect(filterOptions).toContain("Deshabilitados");

    overlayContainer.getContainerElement().innerHTML = "";
    const userRowActions = openRowActionsMenu(0);
    expect(userRowActions).not.toContain("Agregar Pago");
    expect(userRowActions).toContain("Ver Detalle");
    expect(userRowActions).toContain("Editar");
    expect(userRowActions).toContain("Deshabilitar");
    expect(userRowActions).toContain("Borrar");

    component.addPayment({ _id: "user-1", userInfo: { name: "Test" } });
    expect(dialogSpy.open).not.toHaveBeenCalled();
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      SECTION_ACCESS_DENIED_TITLE,
      SECTION_ACCESS_DENIED_MESSAGE,
    );
  });

  it("hides edit, disable, and delete actions in DOM on Trainer and Admin rows for Trainer, while Admin sees them", () => {
    renderPage(trainerToken);

    const trainerRowActions = openRowActionsMenu(1);
    expect(trainerRowActions).toContain("Ver Detalle");
    expect(trainerRowActions).not.toContain("Editar");
    expect(trainerRowActions).not.toContain("Deshabilitar");
    expect(trainerRowActions).not.toContain("Borrar");

    overlayContainer.getContainerElement().innerHTML = "";
    const adminRowActions = openRowActionsMenu(2);
    expect(adminRowActions).toContain("Ver Detalle");
    expect(adminRowActions).not.toContain("Editar");
    expect(adminRowActions).not.toContain("Deshabilitar");
    expect(adminRowActions).not.toContain("Borrar");

    component.editClient("trainer-2");
    component.toggleDisabledClient({ id: "admin-1", disabled: false }, false);
    component.deleteClient(sampleRows[1]);
    expect(routerSpy.navigate).not.toHaveBeenCalled();
    expect(dialogSpy.open).not.toHaveBeenCalled();
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      SECTION_ACCESS_DENIED_TITLE,
      SECTION_ACCESS_DENIED_MESSAGE,
    );

    overlayContainer.getContainerElement().innerHTML = "";
    renderPage(adminToken);
    const adminViewingTrainerActions = openRowActionsMenu(1);
    expect(adminViewingTrainerActions).toContain("Editar");
    expect(adminViewingTrainerActions).toContain("Deshabilitar");
    expect(adminViewingTrainerActions).toContain("Borrar");
  });
});
