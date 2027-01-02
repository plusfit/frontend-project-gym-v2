import { AsyncPipe, DatePipe } from "@angular/common";
import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild } from "@angular/core";
import { FormControl, FormGroup, ReactiveFormsModule } from "@angular/forms";
import { MatDialog } from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatPaginator, PageEvent } from "@angular/material/paginator";
import { MatSelectModule } from "@angular/material/select";
import { Router } from "@angular/router";
import { SnackBarService } from "@core/services/snackbar.service";
import {
  NotificationData,
  NotificationSummary,
} from "@features/notifications/interface/notifications.interface";
import {
  DeleteNotification,
  GetNotifications,
  MarkNotificationSent,
  UndoNotificationSent,
} from "@features/notifications/state/notifications.actions";
import { NotificationsState } from "@features/notifications/state/notifications.state";
import { Actions, Store, ofActionSuccessful } from "@ngxs/store";
import {
  ConfirmDialogComponent,
  DialogType,
} from "@shared/components/confirm-dialog/confirm-dialog.component";
import { Observable, Subject, interval, takeUntil } from "rxjs";
import { environment } from "../../../../../environments/environment";
import { FiltersBarComponent } from "../../../../shared/components/filter-bar/filter-bar.component";
import { PageNotification } from "../../interface/filters.notifications.interface";
import { NotificationReason, NotificationStatus } from "../../enums/notifications.enum";
import {
  ReasonGroup,
  RECENT_CONTACT_DAYS,
  buildWhatsAppUrl,
  canUndo,
  dayEndIso,
  dayStartIso,
  findNextPending,
  flattenGroups,
  getReasonLabel,
  groupByReason,
  isRecentContact,
  isSent,
  toDateInputValue,
} from "../../utils/work-queue.util";

interface SelectOption {
  value: string;
  label: string;
}

/** How often the undo buttons re-check the 10-minute window. */
const CLOCK_TICK_MS = 15_000;

@Component({
  selector: "app-notification-page",
  standalone: true,
  imports: [
    FiltersBarComponent,
    MatPaginator,
    AsyncPipe,
    DatePipe,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: "./notification-page.component.html",
  styleUrl: "./notification-page.component.css",
})
export class NotificationPageComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild(MatPaginator) paginator?: MatPaginator;
  @ViewChild("bulkTrigger") bulkTrigger?: ElementRef<HTMLButtonElement>;

  loading!: Observable<boolean | null>;
  total!: Observable<number | null>;

  readonly recentContactDays = RECENT_CONTACT_DAYS;
  readonly pageSize = environment.config.pageSize;

  readonly statusOptions: SelectOption[] = [
    { value: "", label: "Todos" },
    { value: NotificationStatus.PENDING, label: "Pendiente" },
    { value: NotificationStatus.COMPLETED, label: "Enviado" },
  ];

  readonly reasonOptions: SelectOption[] = [
    { value: "", label: "Todos los motivos" },
    ...Object.values(NotificationReason).map((reason) => ({
      value: reason,
      label: getReasonLabel(reason),
    })),
  ];

  /** Staff who appear as senders in loaded data; there is no staff list endpoint. */
  staffOptions: SelectOption[] = [{ value: "", label: "Todo el equipo" }];

  readonly filtersForm = new FormGroup({
    status: new FormControl<string>("", { nonNullable: true }),
    reason: new FormControl<string>("", { nonNullable: true }),
    sentBy: new FormControl<string>("", { nonNullable: true }),
    from: new FormControl<string>(toDateInputValue(new Date()), { nonNullable: true }),
    to: new FormControl<string>(toDateInputValue(new Date()), { nonNullable: true }),
  });

  groups: ReasonGroup[] = [];
  summary: NotificationSummary | null = null;
  activeId: string | null = null;
  now = new Date();

  filterValues: PageNotification = { page: 1, pageSize: this.pageSize, searchQ: "" };

  private undoExpiredIds = new Set<string>();
  private destroy = new Subject<void>();

  constructor(
    private store: Store,
    private actions: Actions,
    private router: Router,
    private dialog: MatDialog,
    private snackbar: SnackBarService,
  ) {}

  ngOnInit(): void {
    this.loading = this.store.select(NotificationsState.isLoading);
    this.total = this.store.select(NotificationsState.getTotal);

    this.store
      .select(NotificationsState.getNotifications)
      .pipe(takeUntil(this.destroy))
      .subscribe((notifications) => {
        this.groups = groupByReason(notifications ?? []);
        this.rememberSenders(notifications ?? []);
      });
    this.store
      .select(NotificationsState.getSummary)
      .pipe(takeUntil(this.destroy))
      .subscribe((summary) => {
        this.summary = summary;
      });
    this.store
      .select(NotificationsState.getUndoExpiredIds)
      .pipe(takeUntil(this.destroy))
      .subscribe((ids) => {
        this.undoExpiredIds = new Set(ids ?? []);
      });

    interval(CLOCK_TICK_MS)
      .pipe(takeUntil(this.destroy))
      .subscribe(() => {
        this.now = new Date();
      });

    this.filtersForm.valueChanges
      .pipe(takeUntil(this.destroy))
      .subscribe(() => this.applyFilters());

    this.applyFilters();
  }

  /**
   * Returning from the bulk send page, focus belongs on the control that
   * opened it — the courtesy the dialog's restoreFocus used to provide before
   * the flow became a route. The flag travels in the navigation state so only
   * a deliberate return moves focus, never a fresh visit to the list.
   */
  ngAfterViewInit(): void {
    if (!history.state?.focusBulkTrigger) return;

    this.bulkTrigger?.nativeElement.focus();
  }

  get isTodayView(): boolean {
    const today = toDateInputValue(new Date());
    const { from, to, status } = this.filtersForm.getRawValue();
    return from === today && to === today && status !== NotificationStatus.COMPLETED;
  }

  goToWhatsappBulkPage(): void {
    this.router.navigate(["/notificaciones/envio-masivo"]);
  }

  onSearch(searchQuery: { searchQ: string }): void {
    this.filterValues = { ...this.filterValues, searchQ: searchQuery.searchQ ?? "" };
    this.applyFilters();
  }

  paginate(pageEvent: PageEvent): void {
    this.filterValues = {
      ...this.filterValues,
      page: pageEvent.pageIndex + 1,
      pageSize: pageEvent.pageSize,
    };
    this.store.dispatch(new GetNotifications(this.filterValues));
  }

  showToday(): void {
    const today = toDateInputValue(new Date());
    this.filtersForm.patchValue({ from: today, to: today });
  }

  clearDates(): void {
    this.filtersForm.patchValue({ from: "", to: "" });
  }

  /** Builds the request from the form; any filter change restarts at page 1. */
  applyFilters(): void {
    const { status, reason, sentBy, from, to } = this.filtersForm.getRawValue();
    this.filterValues = {
      page: 1,
      pageSize: this.filterValues.pageSize ?? this.pageSize,
      searchQ: this.filterValues.searchQ ?? "",
      status: status as NotificationStatus | "",
      reason: reason as NotificationReason | "",
      sentBy: sentBy || undefined,
      from: from ? dayStartIso(from) : undefined,
      to: to ? dayEndIso(to) : undefined,
    };

    if (this.paginator) {
      this.paginator.pageIndex = 0;
    }
    this.activeId = null;

    this.store.dispatch(new GetNotifications(this.filterValues));
  }

  /**
   * Opens WhatsApp with the prepared text and records the send right away.
   * window.open runs first, inside the click, so popup blockers allow it.
   */
  send(notification: NotificationData): void {
    const url = buildWhatsAppUrl(notification);
    if (!url) {
      this.snackbar.showError("Error", "El cliente no tiene un número de teléfono registrado");
      return;
    }

    window.open(url, "_blank");
    this.activeId = notification._id;
    this.store.dispatch(new MarkNotificationSent(notification._id));
  }

  undo(notification: NotificationData): void {
    this.store.dispatch(new UndoNotificationSent(notification._id));
  }

  /** Moves to the next pending item in queue order and brings it into view. */
  next(): void {
    const nextItem = findNextPending(flattenGroups(this.groups), this.activeId);
    if (!nextItem) {
      this.snackbar.showSuccess("Listo", "No quedan pendientes en esta vista");
      return;
    }

    this.activeId = nextItem._id;
    const element = document.getElementById(this.itemDomId(nextItem));
    element?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    element?.querySelector<HTMLButtonElement>("[data-send-button]")?.focus();
  }

  deleteNotification(notification: NotificationData): void {
    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      width: "500px",
      data: {
        title: "Eliminar notificación",
        contentMessage:
          "¿Estás seguro que deseas eliminar esta notificación? Esta acción no se puede deshacer.",
        type: DialogType.GENERAL,
      },
    });

    dialogRef.componentInstance.confirm.subscribe((confirmed) => {
      if (!confirmed) return;

      this.store.dispatch(new DeleteNotification(notification._id));
      this.actions
        .pipe(ofActionSuccessful(DeleteNotification), takeUntil(this.destroy))
        .subscribe(() => {
          this.snackbar.showSuccess("Éxito", "Notificación eliminada");
        });
    });
  }

  isSent(notification: NotificationData): boolean {
    return isSent(notification);
  }

  canUndo(notification: NotificationData): boolean {
    return !this.undoExpiredIds.has(notification._id) && canUndo(notification, this.now);
  }

  hasRecentContact(notification: NotificationData): boolean {
    return isRecentContact(notification.clientLastContact, this.now);
  }

  reasonLabel(reason: NotificationReason | string): string {
    return getReasonLabel(reason);
  }

  itemDomId(notification: NotificationData): string {
    return `notification-${notification._id}`;
  }

  getReasonBadge(reason: NotificationReason): { text: string; class: string } {
    const base = "px-3 py-1 rounded-full text-xs font-semibold";
    const colors: Record<string, string> = {
      [NotificationReason.FIRST_TIME]: "text-blue-700 bg-blue-100",
      [NotificationReason.INACTIVITY]: "text-orange-700 bg-orange-100",
      [NotificationReason.BIRTHDAY]: "text-pink-700 bg-pink-100",
      [NotificationReason.WEEKLY_GOAL_COMPLETED]: "text-green-700 bg-green-100",
    };
    return {
      text: getReasonLabel(reason),
      class: `${colors[reason] ?? "text-gray-700 bg-gray-100"} ${base}`,
    };
  }

  private rememberSenders(notifications: NotificationData[]): void {
    const known = new Map(this.staffOptions.map((option) => [option.value, option]));
    for (const notification of notifications) {
      const sender = notification.sentBy;
      if (sender?.id && !known.has(sender.id)) {
        known.set(sender.id, { value: sender.id, label: sender.name });
      }
    }
    this.staffOptions = [...known.values()];
  }

  ngOnDestroy(): void {
    this.destroy.next();
    this.destroy.complete();
  }
}
