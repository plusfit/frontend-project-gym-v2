import { Component, OnDestroy, OnInit, ViewChild } from "@angular/core";
import { FormControl } from "@angular/forms";
import { MatPaginator, PageEvent } from "@angular/material/paginator";
import { ActivatedRoute, Router } from "@angular/router";
import { EClientRole } from "@core/enums/client-role.enum";
import {
  AddAvailableDays,
  DeleteClient,
  GetClients,
  ToggleDisabledClient,
} from "@features/client/state/clients.actions";
import { Actions, Store, ofActionSuccessful } from "@ngxs/store";
import {
  ConfirmDialogComponent,
  DialogType,
} from "@shared/components/confirm-dialog/confirm-dialog.component";
import {
  SECTION_ACCESS_DENIED_MESSAGE,
  SECTION_ACCESS_DENIED_TITLE,
  canEditAccount,
  canManageAccountRole,
} from "@core/utilities/jwt-role.helper";
import { AuthState } from "@features/auth/state/auth.state";
import { CreatePayment } from "@features/payments/state/payments.actions";
import { environment } from "../../../../../environments/environment";
import { FiltersBarComponent } from "../../../../shared/components/filter-bar/filter-bar.component";
import { Observable, Subject, takeUntil } from "rxjs";
import { Client } from "@features/client/interface/clients.interface";
import { AsyncPipe } from "@angular/common";
import { ClientsState } from "@features/client/state/clients.state";
import { AddPaymentDialogComponent } from "../../components/add-payment-dialog/add-payment-dialog.component";
import { MatDialog } from "@angular/material/dialog";
import { SnackBarService } from "@core/services/snackbar.service";
import { FilterSelectComponent } from "../../../../shared/components/filter-select/filter-select.component";
import { TableComponent } from "../../../../shared/components/table/table.component";

import { GenerateCsvDialogComponent } from "../../components/generate-csv-dialog/generate-csv-dialog.component";
import { firstValueFrom } from "rxjs";

@Component({
  selector: "app-client-page",
  standalone: true,
  imports: [FiltersBarComponent, TableComponent, MatPaginator, AsyncPipe, FilterSelectComponent],
  templateUrl: "./client-page.component.html",
  styleUrl: "./client-page.component.css",
})
export class ClientPageComponent implements OnInit, OnDestroy {
  @ViewChild(MatPaginator) paginator?: MatPaginator;

  clients!: Observable<Client[] | null>;
  loading!: Observable<boolean | null>;
  total!: Observable<number | null>;
  filterControl = new FormControl("all");

  pageSize = environment.config.pageSize;
  filterValues: any | null = null;
  isAdmin = false;
  displayedColumns: string[] = [
    "userInfo.avatarUrl",
    "userInfo.name",
    "userInfo.CI",
    "email",
    "lastAccess",
    "acciones",
  ];

  private destroy = new Subject<void>();

  constructor(
    private store: Store,
    private actions: Actions,
    private router: Router,
    private route: ActivatedRoute,
    private dialog: MatDialog,
    private snackbar: SnackBarService,
  ) { }

  ngOnInit(): void {
    this.isAdmin = this.store.selectSnapshot(AuthState.isAdmin);
    this.updateDisplayedColumns(EClientRole.CLIENT);

    this.clients = this.store.select(ClientsState.getClients);
    this.loading = this.store.select(ClientsState.isLoading);
    this.total = this.store.select(ClientsState.getTotal);
    const overdue =
      this.isAdmin && this.route.snapshot.queryParamMap.get("overdue") === "true";
    if (overdue) this.filterControl.setValue("overdue", { emitEvent: false });
    this.filterValues = {
      page: 1,
      pageSize: this.pageSize,
      searchQ: "",
      withoutPlan: false,
      disabled: false,
      overdue,
      role: EClientRole.CLIENT,
    };
    this.store.dispatch(new GetClients(this.filterValues));

    // Escuchar cambios en el control de filtro
    this.filterControl.valueChanges.pipe(takeUntil(this.destroy)).subscribe((value) => {
      if (value !== null) {
        this.applyFilterFromControl(value);
      }
    });
  }

  async generateCsv(): Promise<void> {
    const total = await firstValueFrom(this.total);
    if (!total) {
      this.snackbar.showError("Error", "No hay clientes para exportar");
      return;
    }

    this.dialog.open(GenerateCsvDialogComponent, {
      width: "500px",
      data: {
        filters: this.filterValues,
        total: total,
      },
    });
  }

  currentSearchQuery: string = '';

  paginate(pageEvent: PageEvent): void {
    const currentPage = pageEvent.pageIndex + 1;
    const currentPageSize = pageEvent.pageSize;

    this.filterValues = {
      ...this.filterValues,
      page: currentPage,
      pageSize: currentPageSize,
      ...(this.currentSearchQuery ? { searchQ: this.currentSearchQuery } : {}),
    };

    this.store.dispatch(new GetClients(this.filterValues));
  }

  onSearch(searchQuery: { searchQ: string }): void {
    this.currentSearchQuery = searchQuery.searchQ;

    this.filterValues = {
      ...this.filterValues,
      page: 1,
      searchQ: this.currentSearchQuery,
    };

    if (this.paginator) {
      this.paginator.pageIndex = 0;
    }

    this.store.dispatch(new GetClients(this.filterValues));
  }

  private updateDisplayedColumns(role: EClientRole): void {
    if (!this.isAdmin) {
      this.displayedColumns = [
        "userInfo.avatarUrl",
        "userInfo.name",
        "userInfo.CI",
        "email",
        "lastAccess",
        "acciones",
      ];
      return;
    }

    this.displayedColumns =
      role === EClientRole.TRAINER
        ? [
            "userInfo.avatarUrl",
            "userInfo.name",
            "userInfo.CI",
            "email",
            "lastAccess",
            "disabled",
            "acciones",
          ]
        : [
            "userInfo.avatarUrl",
            "userInfo.name",
            "userInfo.CI",
            "email",
            "lastAccess",
            "estadoPago",
            "acciones",
          ];
  }

  onFilterChange(filters: {
    withoutPlan: boolean;
    disabled?: boolean;
    overdue: boolean;
    role?: EClientRole;
  }): void {
    const role =
      this.isAdmin && filters.role === EClientRole.TRAINER
        ? EClientRole.TRAINER
        : EClientRole.CLIENT;
    const disabled =
      role === EClientRole.TRAINER ? filters.disabled : (filters.disabled ?? false);

    this.updateDisplayedColumns(role);

    this.filterValues = {
      ...this.filterValues,
      page: 1,
      withoutPlan: filters.withoutPlan,
      disabled,
      overdue: this.isAdmin ? filters.overdue : false,
      role,
    };

    if (this.paginator) {
      this.paginator.pageIndex = 0;
    }

    this.store.dispatch(new GetClients(this.filterValues));
  }

  private applyFilterFromControl(selectedValue: string): void {
    let withoutPlan = false;
    let disabled: boolean | undefined = false;
    let overdue = false;
    let role = EClientRole.CLIENT;

    if (selectedValue === "disabled") {
      disabled = true;
    } else if (selectedValue === "withoutPlan") {
      withoutPlan = true;
    } else if (selectedValue === "overdue" && this.isAdmin) {
      overdue = true;
    } else if (selectedValue === "trainers" && this.isAdmin) {
      role = EClientRole.TRAINER;
      disabled = undefined;
    }

    this.updateDisplayedColumns(role);

    this.filterValues = {
      ...this.filterValues,
      page: 1,
      withoutPlan,
      disabled,
      overdue,
      role,
    };

    if (this.paginator) {
      this.paginator.pageIndex = 0;
    }

    this.store.dispatch(new GetClients(this.filterValues));
  }

  readonly canEditClientRow = (
    client: { _id?: string; id?: string; role?: string } | null | undefined,
  ): boolean => {
    const actorRole = this.store.selectSnapshot(AuthState.userRole);
    const actorId = this.store.selectSnapshot(AuthState.userId);
    const targetId = client?._id || client?.id;
    return canEditAccount(actorRole, client?.role, actorId, targetId);
  };

  readonly canManageClientRow = (client: { role?: string } | null | undefined): boolean => {
    const actorRole = this.store.selectSnapshot(AuthState.userRole);
    return canManageAccountRole(actorRole, client?.role);
  };

  private findClientById(id: string | undefined): { _id?: string; id?: string; role?: string } | undefined {
    if (!id) {
      return undefined;
    }
    const clients = (this.store.selectSnapshot(ClientsState.getClients) ?? []) as Array<{
      _id?: string;
      id?: string;
      role?: string;
    }>;
    return clients.find((client) => client._id === id || client.id === id);
  }

  private assertCanEditClient(
    target: { _id?: string; id?: string; role?: string } | undefined,
  ): boolean {
    if (!this.canEditClientRow(target)) {
      this.snackbar.showError(SECTION_ACCESS_DENIED_TITLE, SECTION_ACCESS_DENIED_MESSAGE);
      return false;
    }
    return true;
  }

  private assertCanManageClient(target: { role?: string } | undefined): boolean {
    if (!this.canManageClientRow(target)) {
      this.snackbar.showError(SECTION_ACCESS_DENIED_TITLE, SECTION_ACCESS_DENIED_MESSAGE);
      return false;
    }
    return true;
  }

  createClient(): void {
    this.router.navigate(["/clientes/crear"]);
  }

  editClient(id: string): void {
    const target = this.findClientById(id) ?? { id };
    if (!this.assertCanEditClient(target)) {
      return;
    }
    this.router.navigate([`/clientes/${id}`]);
  }

  seeDetailClient(id: string): void {
    this.router.navigate([`/clientes/detalle/${id}`]);
  }

  addPayment(client: any): void {
    if (!this.store.selectSnapshot(AuthState.isAdmin)) {
      this.snackbar.showError(SECTION_ACCESS_DENIED_TITLE, SECTION_ACCESS_DENIED_MESSAGE);
      return;
    }

    const dialogRef = this.dialog.open(AddPaymentDialogComponent, {
      width: "500px",
      data: {
        clientName: client.userInfo?.name || "Cliente",
        clientId: client._id || client.id,
        planId: client.planId
      },
    });

    dialogRef.componentInstance.confirm.subscribe((result) => {
      if (result) {
        // 1. Agregar días disponibles al cliente
        this.store.dispatch(new AddAvailableDays(result.clientId, result.days));

        // 2. Registrar el pago en el sistema
        this.store.dispatch(new CreatePayment(result.amount, result.clientId, result.clientName));

        // Actualizar la lista de clientes después de ambas operaciones
        this.actions
          .pipe(ofActionSuccessful(AddAvailableDays), takeUntil(this.destroy))
          .subscribe(() => {
            this.store.dispatch(new GetClients(this.filterValues));
          });
      }
    });
  }

  toggleDisabledClient(event: any, disabled: boolean): void {
    const target = event?.role ? event : this.findClientById(event?.id || event?._id);
    if (!this.assertCanManageClient(target)) {
      return;
    }

    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      width: "500px",
      data: {
        title: `${disabled ? "Habilitar" : "Deshabilitar"} cliente`,
        contentMessage: `¿Estás seguro que desea ${disabled ? "habilitar" : "deshabilitar"} este cliente?`,
        type: disabled ? DialogType.ENABLE_CLIENT : DialogType.DISABLE_CLIENT,
      },
    });

    dialogRef.componentInstance.confirm.subscribe((value) => {
      if (!value) return;
      const toggleDisabled = !disabled;
      this.store.dispatch(new ToggleDisabledClient(event.id, toggleDisabled));
      this.actions
        .pipe(ofActionSuccessful(ToggleDisabledClient), takeUntil(this.destroy))
        .subscribe(() => {
          this.snackbar.showSuccess(
            "Exito",
            `Cliente ${disabled ? "habilitado" : "deshabilitado"} correctamente`,
          );
        });
    });
  }

  deleteClient(event: any): void {
    const id = event?._id || event?.id || event;
    const target = event?.role ? event : this.findClientById(id);
    if (!this.assertCanManageClient(target)) {
      return;
    }

    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      width: "500px",
      data: {
        title: "Eliminar cliente",
        contentMessage:
          "¿Estás seguro que deseas eliminar este cliente? Esta acción no se puede deshacer y se eliminarán todos sus datos asociados.",
        type: DialogType.DELETE_CLIENT,
      },
    });

    dialogRef.componentInstance.confirm.subscribe((confirmed) => {
      if (!confirmed) return;

      const id = event?._id || event?.id || event; // pass only the id
      this.store.dispatch(new DeleteClient(id));
      this.actions.pipe(ofActionSuccessful(DeleteClient), takeUntil(this.destroy)).subscribe(() => {
        this.snackbar.showSuccess("Éxito", "Cliente eliminado");
      });
      this.actions.pipe(ofActionSuccessful(DeleteClient), takeUntil(this.destroy)).subscribe(() => {
        this.snackbar.showSuccess("Éxito", "Cliente eliminado");
      });
    });
  }

  getPaymentStatus(client: Client & { availableDays?: number }): { text: string; class: string } {
    const availableDays = client.availableDays || 0;
    if (availableDays > 0) {
      return {
        text: "Al día",
        class: "text-green-600 bg-green-100 px-2 py-1 rounded-full text-xs font-medium",
      };
    }

    return {
      text: "Atrasado",
      class: "text-red-600 bg-red-100 px-2 py-1 rounded-full text-xs font-medium",
    };
  }

  ngOnDestroy(): void {
    this.destroy.next();
    this.destroy.complete();
  }
}
