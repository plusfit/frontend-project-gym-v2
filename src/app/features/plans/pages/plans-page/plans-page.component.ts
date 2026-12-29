import { financeAccess } from "@core/guards/finance.guard";
import { AsyncPipe } from "@angular/common";
import { Component, OnDestroy, OnInit, ViewChild } from "@angular/core";
import { MatDialog, MatDialogRef } from "@angular/material/dialog";
import { MatPaginator, PageEvent } from "@angular/material/paginator";
import { Router } from "@angular/router";
import { SnackBarService } from "@core/services/snackbar.service";
import { Plan } from "@features/plans/interfaces/plan.interface";
import {
  DeletePlan,
  GetClientsByPlanId,
  GetPlans,
} from "@features/plans/state/plan.actions";
import { PlansState } from "@features/plans/state/plan.state";
import { Actions, Store, ofActionSuccessful } from "@ngxs/store";
import {
  ConfirmDialogComponent,
  DialogType,
} from "@shared/components/confirm-dialog/confirm-dialog.component";
import { FiltersBarComponent } from "@shared/components/filter-bar/filter-bar.component";
import { TableComponent } from "@shared/components/table/table.component";
import { FilterValues } from "@shared/interfaces/filters.interface";
import { Observable, Subject, take, takeUntil } from "rxjs";
import { environment } from "../../../../../environments/environment";

@Component({
  selector: "app-plan-page",
  standalone: true,
  imports: [FiltersBarComponent, TableComponent, AsyncPipe, MatPaginator],
  templateUrl: "./plans-page.component.html",
})
export class PlansPageComponent implements OnInit, OnDestroy {
  readonly canViewFinances = financeAccess();
  plans!: Observable<Plan[] | null>;
  loading!: Observable<boolean | null>;
  total!: Observable<number | null>;

  displayedColumns: string[] = [
    "name",
    "type",
    "sexType",
    "createdAt",
    "updatedAt",
    "acciones",
  ];
  pageSize: number = environment.config.pageSize;
  filterValues: FilterValues | null = null;

  private destroy = new Subject<void>();

  @ViewChild(MatPaginator) paginator!: MatPaginator;

  constructor(
    private store: Store,
    private actions: Actions,
    private snackbar: SnackBarService,
    private router: Router,
    private dialog: MatDialog,
  ) {}

  currentSearchQuery: string = '';

  ngOnInit(): void {
    this.plans = this.store.select(PlansState.getPlans);
    this.loading = this.store.select(PlansState.isLoading);
    this.total = this.store.select(PlansState.getTotal);
    
    this.filterValues = {
      page: 1,
      pageSize: this.pageSize,
    };
    
    this.store.dispatch(new GetPlans(this.filterValues));
  }

  paginate(pageEvent: PageEvent): void {
    const currentPage = pageEvent.pageIndex + 1;
    const currentPageSize = pageEvent.pageSize;
    
    this.filterValues = {
      page: currentPage,
      pageSize: currentPageSize,
      ...(this.currentSearchQuery ? { searchQ: this.currentSearchQuery } : {}),
    };
    
    this.store.dispatch(new GetPlans(this.filterValues));
  }

  onSearch(searchQuery: { searchQ: string }): void {
    this.currentSearchQuery = searchQuery.searchQ;
    
    this.filterValues = {
      page: 1,
      pageSize: this.pageSize,
      ...(this.currentSearchQuery ? { searchQ: this.currentSearchQuery } : {}),
    };

    if (this.paginator) {
      this.paginator.pageIndex = 0;
    }

    this.store.dispatch(new GetPlans(this.filterValues));
  }

  createPlan(): void {
    this.router.navigate(["/planes/crear"]);
  }

  editPlan(id: string): void {
    this.router.navigate([`/planes/${id}`]);
  }

  deletePlan(event: string): void {
    this.store.dispatch(new GetClientsByPlanId(event));
    this.actions
      .pipe(ofActionSuccessful(GetClientsByPlanId), take(1))
      .subscribe(
        () => {
          const clients = this.store.selectSnapshot(PlansState.getPlanClients);
          if (clients.length > 0) {
            this.openDialog(event, clients);
          } else {
            this.openDialog(event);
          }
        },
        (error: any) => {
          this.snackbar.showError("Error", error.error.message);
        },
      );
  }

  openDialog(plan: any, clientsList?: { email: string }[]): void {
    const dialogRef: MatDialogRef<ConfirmDialogComponent> = this.dialog.open(
      ConfirmDialogComponent,
      {
        width: "500px",
        data: {
          title: "Eliminar Plan",
          contentMessage: clientsList
            ? this.parseClientListToString(clientsList)
            : "¿Estás seguro de que deseas eliminar el Plan? Esta acción no se puede deshacer.",
          type: DialogType.DELETE_PLAN,
        },
      },
    );

    dialogRef.componentInstance.confirm.subscribe((value: boolean) => {
      if (!value) return;
      this.store.dispatch(new DeletePlan(plan._id));
      this.actions
        .pipe(ofActionSuccessful(DeletePlan), takeUntil(this.destroy))
        .subscribe(() => {
          this.snackbar.showSuccess("Éxito", "Plan eliminado correctamente");
        });
    });
  }

  parseClientListToString(clientsList: { email: string }[]): string {
    return `El plan tiene asignado los siguientes clientes: ${clientsList.map((client: { email: string }) => client.email).join(", ")}`;
  }

  getSexTypeLabel(sexType: string): string {
    const sexTypeLabels: { [key: string]: string } = {
      male: "Hombre",
      female: "Mujer",
      unisex: "Unisex",
    };
    return sexTypeLabels[sexType] || sexType;
  }

  getSexTypeBadgeClass(sexType: string): string {
    const sexTypeClasses: { [key: string]: string } = {
      male: "bg-blue-100 text-blue-800",
      female: "bg-pink-100 text-pink-800",
      unisex: "bg-gray-100 text-gray-800",
    };
    return sexTypeClasses[sexType] || "bg-gray-100 text-gray-800";
  }

  ngOnDestroy(): void {
    this.destroy.next();
    this.destroy.complete();
  }
}
