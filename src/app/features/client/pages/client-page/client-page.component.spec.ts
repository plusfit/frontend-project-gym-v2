import { OverlayContainer } from "@angular/cdk/overlay";
import { EventEmitter } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { ActivatedRoute, Router, convertToParamMap } from "@angular/router";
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
import { GetClients, ToggleDisabledClient } from "@features/client/state/clients.actions";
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
  let dispatchSpy: jasmine.Spy;

  const adminToken = createTestJwt({ _id: "admin-1", role: EClientRole.ADMIN });
  const trainerToken = createTestJwt({ _id: "trainer-self", role: EClientRole.TRAINER });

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
      _id: "trainer-self",
      id: "trainer-self",
      email: "mi-perfil@plusfit.uy",
      role: EClientRole.TRAINER,
      disabled: false,
      availableDays: 0,
      userInfo: { name: "Mi Perfil Entrenador", CI: "11345678" },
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
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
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

  it("hides payment column and add-payment menu item but offers the overdue filter to Trainer", () => {
    renderPage(trainerToken);

    const headerTexts = Array.from(
      fixture.nativeElement.querySelectorAll("th"),
    ).map((th: any) => th.textContent.replace(/\s+/g, " ").trim().toLowerCase());
    expect(headerTexts).not.toContain("estado de pago");

    const filterOptions = openFilterOptions();
    expect(filterOptions).toContain("Atrasados");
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

  for (const [role, token] of [
    ["Admin", adminToken],
    ["Trainer", trainerToken],
  ]) {
    it(`opens the list filtered by overdue from the Inicio link for ${role}`, () => {
      const route = TestBed.inject(ActivatedRoute);
      (route.snapshot as any).queryParamMap = convertToParamMap({ overdue: "true" });
      renderPage(token);

      const action = dispatchSpy.calls.mostRecent().args[0] as GetClients;
      expect(action.payload.overdue).toBeTrue();
      expect(component.filterControl.value).toBe("overdue");
    });

    it(`filters by overdue from the filter and keeps it on search and pagination for ${role}`, () => {
      renderPage(token);
      dispatchSpy.calls.reset();
      openFilterOptions();
      const option = Array.from(
        overlayContainer.getContainerElement().querySelectorAll("mat-option"),
      ).find((el) => el.textContent?.trim() === "Atrasados") as HTMLElement;
      option.click();
      fixture.detectChanges();
      component.onSearch({ searchQ: "ana" });
      component.paginate({ pageIndex: 1, pageSize: 8, length: 20 });

      const payloads = dispatchSpy.calls.allArgs().map(([action]) => action.payload);
      expect(payloads.length).toBeGreaterThanOrEqual(3);
      expect(payloads.every((payload) => payload.overdue === true)).toBeTrue();
    });
  }

  it("keeps the clients CSV export available to Trainer", async () => {
    renderPage(trainerToken);

    expect(fixture.nativeElement.textContent).toContain("Generar CSV");
    await component.generateCsv();
    expect(dialogSpy.open).toHaveBeenCalledTimes(1);
  });

  it("allows Trainer to edit own account (but not disable or delete) and blocks all mutations on other Trainer and Admin rows", () => {
    renderPage(trainerToken);

    // Row 1: own Trainer account -> Edit visible, Disable & Delete hidden
    const ownRowActions = openRowActionsMenu(1);
    expect(ownRowActions).toContain("Ver Detalle");
    expect(ownRowActions).toContain("Editar");
    expect(ownRowActions).not.toContain("Deshabilitar");
    expect(ownRowActions).not.toContain("Borrar");

    // Row 2: another Trainer -> Edit, Disable, Delete hidden
    overlayContainer.getContainerElement().innerHTML = "";
    const otherTrainerRowActions = openRowActionsMenu(2);
    expect(otherTrainerRowActions).toContain("Ver Detalle");
    expect(otherTrainerRowActions).not.toContain("Editar");
    expect(otherTrainerRowActions).not.toContain("Deshabilitar");
    expect(otherTrainerRowActions).not.toContain("Borrar");

    // Row 3: Admin -> Edit, Disable, Delete hidden
    overlayContainer.getContainerElement().innerHTML = "";
    const adminRowActions = openRowActionsMenu(3);
    expect(adminRowActions).toContain("Ver Detalle");
    expect(adminRowActions).not.toContain("Editar");
    expect(adminRowActions).not.toContain("Deshabilitar");
    expect(adminRowActions).not.toContain("Borrar");

    // Own account: edit navigates, disable & delete blocked
    component.editClient("trainer-self");
    expect(routerSpy.navigate).toHaveBeenCalledWith(["/clientes/trainer-self"]);

    routerSpy.navigate.calls.reset();
    snackbarSpy.showError.calls.reset();
    component.toggleDisabledClient({ id: "trainer-self", disabled: false }, false);
    component.deleteClient(sampleRows[1]);
    expect(dialogSpy.open).not.toHaveBeenCalled();
    expect(snackbarSpy.showError).toHaveBeenCalledTimes(2);

    // Other Trainer & Admin: edit, disable, delete blocked
    snackbarSpy.showError.calls.reset();
    component.editClient("trainer-2");
    component.editClient("admin-1");
    component.toggleDisabledClient({ id: "trainer-2", disabled: false }, false);
    component.toggleDisabledClient({ id: "admin-1", disabled: false }, false);
    component.deleteClient(sampleRows[2]);
    component.deleteClient(sampleRows[3]);
    expect(routerSpy.navigate).not.toHaveBeenCalled();
    expect(dialogSpy.open).not.toHaveBeenCalled();
    expect(snackbarSpy.showError).toHaveBeenCalledWith(
      SECTION_ACCESS_DENIED_TITLE,
      SECTION_ACCESS_DENIED_MESSAGE,
    );

    // Admin sees Edit, Disable, Delete on Trainer rows
    overlayContainer.getContainerElement().innerHTML = "";
    renderPage(adminToken);
    const adminViewingTrainerActions = openRowActionsMenu(2);
    expect(adminViewingTrainerActions).toContain("Editar");
    expect(adminViewingTrainerActions).toContain("Deshabilitar");
    expect(adminViewingTrainerActions).toContain("Borrar");
  });

  it("shows Entrenadores filter only to Admin, keeps User as default, and preserves Trainer role on search and pagination", () => {
    renderPage(adminToken);

    const initialAction = dispatchSpy.calls.mostRecent().args[0] as GetClients;
    expect(initialAction).toEqual(jasmine.any(GetClients));
    expect(initialAction.payload.role).toBe(EClientRole.CLIENT);

    const adminFilterOptions = openFilterOptions();
    expect(adminFilterOptions).toContain("Entrenadores");

    // Select Entrenadores option from rendered dropdown
    const trainerOption = Array.from(
      overlayContainer.getContainerElement().querySelectorAll("mat-option"),
    ).find((el) => el.textContent?.trim() === "Entrenadores") as HTMLElement | undefined;
    expect(trainerOption).toBeDefined();

    dispatchSpy.calls.reset();
    trainerOption?.click();
    fixture.detectChanges();

    // Selecting Entrenadores dispatches GetClients once with role=Trainer and disabled omitted
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
    const trainerFilterAction = dispatchSpy.calls.mostRecent().args[0] as GetClients;
    expect(trainerFilterAction.payload.role).toBe(EClientRole.TRAINER);
    expect(trainerFilterAction.payload.disabled).toBeUndefined();
    expect(trainerFilterAction.payload.page).toBe(1);

    // Search preserves role=Trainer and disabled=undefined
    dispatchSpy.calls.reset();
    component.onSearch({ searchQ: "Carlos" });
    const searchAction = dispatchSpy.calls.mostRecent().args[0] as GetClients;
    expect(searchAction.payload.role).toBe(EClientRole.TRAINER);
    expect(searchAction.payload.disabled).toBeUndefined();
    expect(searchAction.payload.searchQ).toBe("Carlos");
    expect(searchAction.payload.page).toBe(1);

    // Pagination preserves role=Trainer, disabled=undefined and searchQ
    dispatchSpy.calls.reset();
    component.paginate({ pageIndex: 1, pageSize: 10, length: 20 });
    const pageAction = dispatchSpy.calls.mostRecent().args[0] as GetClients;
    expect(pageAction.payload.role).toBe(EClientRole.TRAINER);
    expect(pageAction.payload.disabled).toBeUndefined();
    expect(pageAction.payload.page).toBe(2);
    expect(pageAction.payload.searchQ).toBe("Carlos");

    // Admin can open Edit on a Trainer row from the list
    routerSpy.navigate.calls.reset();
    component.editClient("trainer-2");
    expect(routerSpy.navigate).toHaveBeenCalledWith(["/clientes/trainer-2"]);

    // Trainer does NOT see Entrenadores filter and cannot force role=Trainer
    overlayContainer.getContainerElement().innerHTML = "";
    renderPage(trainerToken);
    const trainerFilterOptions = openFilterOptions();
    expect(trainerFilterOptions).not.toContain("Entrenadores");

    dispatchSpy.calls.reset();
    component.filterControl.setValue("trainers");
    const blockedTrainerAction = dispatchSpy.calls.mostRecent().args[0] as GetClients;
    expect(blockedTrainerAction.payload.role).toBe(EClientRole.CLIENT);
    expect(blockedTrainerAction.payload.disabled).toBeFalse();
  });

  it("renders enabled and disabled trainers with Estado badges and lets Admin re-enable or edit a disabled trainer", () => {
    const trainerRows = [
      {
        _id: "trainer-active",
        id: "trainer-active",
        email: "activo@plusfit.uy",
        role: EClientRole.TRAINER,
        disabled: false,
        availableDays: 0,
        userInfo: { name: "Coach Activo", CI: "11111111" },
      },
      {
        _id: "trainer-disabled",
        id: "trainer-disabled",
        email: "inactivo@plusfit.uy",
        role: EClientRole.TRAINER,
        disabled: true,
        availableDays: 0,
        userInfo: { name: "Coach Inactivo", CI: "22222222" },
      },
    ];

    renderPage(adminToken, trainerRows);
    component.filterControl.setValue("trainers");
    fixture.detectChanges();

    const headerTexts = Array.from(fixture.nativeElement.querySelectorAll("th")).map((th: any) =>
      th.textContent.replace(/\s+/g, " ").trim().toLowerCase(),
    );
    expect(headerTexts).toContain("estado");

    const rows = Array.from(fixture.nativeElement.querySelectorAll("tbody tr")) as HTMLElement[];
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain("Habilitado");
    expect(rows[1].textContent).toContain("Deshabilitado");

    // Disabled trainer row menu exposes Habilitar and Editar
    overlayContainer.getContainerElement().innerHTML = "";
    const disabledTrainerActions = openRowActionsMenu(1);
    expect(disabledTrainerActions).toContain("Habilitar");
    expect(disabledTrainerActions).toContain("Editar");

    // Re-enabling confirms and dispatches ToggleDisabledClient(id, false)
    const confirmEmitter = new EventEmitter<boolean>();
    dialogSpy.open.and.returnValue({
      componentInstance: { confirm: confirmEmitter },
    } as any);

    dispatchSpy.calls.reset();
    component.toggleDisabledClient({ id: "trainer-disabled", disabled: true }, true);
    confirmEmitter.emit(true);

    expect(dispatchSpy).toHaveBeenCalledWith(new ToggleDisabledClient("trainer-disabled", false));

    // Admin can open Edit on the disabled trainer to demote them
    routerSpy.navigate.calls.reset();
    component.editClient("trainer-disabled");
    expect(routerSpy.navigate).toHaveBeenCalledWith(["/clientes/trainer-disabled"]);

    // Switching back to Todos restores disabled=false, role=User, and Estado de Pago column
    dispatchSpy.calls.reset();
    component.filterControl.setValue("all");
    fixture.detectChanges();
    const backToUsersAction = dispatchSpy.calls.mostRecent().args[0] as GetClients;
    expect(backToUsersAction.payload.role).toBe(EClientRole.CLIENT);
    expect(backToUsersAction.payload.disabled).toBeFalse();
    const restoredHeaders = Array.from(fixture.nativeElement.querySelectorAll("th")).map((th: any) =>
      th.textContent.replace(/\s+/g, " ").trim().toLowerCase(),
    );
    expect(restoredHeaders).toContain("estado de pago");
    expect(restoredHeaders).not.toContain("estado");
  });
});
