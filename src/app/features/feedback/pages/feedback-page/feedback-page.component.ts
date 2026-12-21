import { Component, OnDestroy, OnInit, ViewChild } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatDatepickerModule } from "@angular/material/datepicker";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatSelectModule } from "@angular/material/select";
import { MatMenuModule } from "@angular/material/menu";
import { MatNativeDateModule } from "@angular/material/core";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatDialog } from "@angular/material/dialog";
import { MatPaginatorModule, PageEvent } from "@angular/material/paginator";
import { Store } from "@ngxs/store";
import { Observable, Subject, merge, takeUntil } from "rxjs";

import { FiltersBarComponent } from "@shared/components/filter-bar/filter-bar.component";
import { LoaderComponent } from "@shared/components/loader/loader.component";
import {
  ConfirmDialogComponent,
  DialogType,
} from "@shared/components/confirm-dialog/confirm-dialog.component";

import { FeedbackState } from "../../state/feedback.state";
import {
  GetFeedbacks,
  SetFeedbackFilters,
  SetFeedbackPage,
  UpdateFeedbackStatus,
} from "../../state/feedback.actions";
import {
  Feedback,
  FeedbackCategory,
  FeedbackFilters,
  FeedbackStatus,
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STATUS_BADGE_CLASSES,
  FEEDBACK_STATUS_LABELS,
} from "../../interfaces/feedback.interface";
import { FeedbackCommentDialogComponent } from "../../components/feedback-comment-dialog/feedback-comment-dialog.component";

@Component({
  selector: "app-feedback-page",
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatIconModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatMenuModule,
    MatNativeDateModule,
    MatTooltipModule,
    MatPaginatorModule,
    FiltersBarComponent,
    LoaderComponent,
  ],
  templateUrl: "./feedback-page.component.html",
})
export class FeedbackPageComponent implements OnInit, OnDestroy {
  @ViewChild(FiltersBarComponent) filterBar?: FiltersBarComponent;

  private destroy$ = new Subject<void>();

  // NGXS observables
  feedbacks$: Observable<Feedback[]>;
  loading$: Observable<boolean>;
  totalCount$: Observable<number>;
  currentPage$: Observable<number>;
  pageSize$: Observable<number>;
  updatingId$: Observable<string | null>;
  hasError$: Observable<boolean>;
  errorMessage$: Observable<string>;

  // Filter controls
  statusControl = new FormControl<FeedbackStatus | "all">("all", { nonNullable: true });
  categoryControl = new FormControl<FeedbackCategory | "all">("all", { nonNullable: true });
  ratingControl = new FormControl<number | "all">("all", { nonNullable: true });
  dateFromControl = new FormControl<Date | null>(null);
  dateToControl = new FormControl<Date | null>(null);
  private searchTerm = "";

  readonly statusLabels = FEEDBACK_STATUS_LABELS;
  readonly categoryLabels = FEEDBACK_CATEGORY_LABELS;
  readonly statusBadgeClasses = FEEDBACK_STATUS_BADGE_CLASSES;
  readonly stars = [1, 2, 3, 4, 5];
  readonly commentMaxLength = 60;

  readonly statusOptions: { value: FeedbackStatus | "all"; label: string }[] = [
    { value: "all", label: "Todos los estados" },
    { value: "new", label: FEEDBACK_STATUS_LABELS.new },
    { value: "in_review", label: FEEDBACK_STATUS_LABELS.in_review },
    { value: "resolved", label: FEEDBACK_STATUS_LABELS.resolved },
  ];

  readonly categoryOptions: { value: FeedbackCategory | "all"; label: string }[] = [
    { value: "all", label: "Todas las categorías" },
    { value: "facilities", label: FEEDBACK_CATEGORY_LABELS.facilities },
    { value: "class_coach", label: FEEDBACK_CATEGORY_LABELS.class_coach },
    { value: "routine", label: FEEDBACK_CATEGORY_LABELS.routine },
    { value: "cleaning", label: FEEDBACK_CATEGORY_LABELS.cleaning },
    { value: "environment", label: FEEDBACK_CATEGORY_LABELS.environment },
    { value: "other", label: FEEDBACK_CATEGORY_LABELS.other },
  ];

  readonly ratingOptions: { value: number | "all"; label: string }[] = [
    { value: "all", label: "Todas las notas" },
    { value: 5, label: "5 estrellas" },
    { value: 4, label: "4 estrellas" },
    { value: 3, label: "3 estrellas" },
    { value: 2, label: "2 estrellas" },
    { value: 1, label: "1 estrella" },
  ];

  readonly allStatuses: FeedbackStatus[] = ["new", "in_review", "resolved"];

  constructor(
    private store: Store,
    private dialog: MatDialog
  ) {
    this.feedbacks$ = this.store.select(FeedbackState.getFeedbacks);
    this.loading$ = this.store.select(FeedbackState.isLoading);
    this.totalCount$ = this.store.select(FeedbackState.getTotal);
    this.currentPage$ = this.store.select(FeedbackState.getCurrentPage);
    this.pageSize$ = this.store.select(FeedbackState.getPageSize);
    this.updatingId$ = this.store.select(FeedbackState.getUpdatingId);
    this.hasError$ = this.store.select(FeedbackState.hasError);
    this.errorMessage$ = this.store.select(FeedbackState.getErrorMessage);
  }

  ngOnInit(): void {
    merge(
      this.statusControl.valueChanges,
      this.categoryControl.valueChanges,
      this.ratingControl.valueChanges,
      this.dateFromControl.valueChanges,
      this.dateToControl.valueChanges
    )
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.applyFilters());

    this.store.dispatch(new SetFeedbackFilters(this.buildFilters()));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSearch(values: { searchQ: string | null }): void {
    this.searchTerm = values?.searchQ?.trim() ?? "";
    this.applyFilters();
  }

  applyFilters(): void {
    this.store.dispatch(new SetFeedbackFilters(this.buildFilters()));
  }

  private buildFilters(): Partial<FeedbackFilters> {
    const status = this.statusControl.value;
    const category = this.categoryControl.value;
    const rating = this.ratingControl.value;
    const dateFrom = this.dateFromControl.value;
    const dateTo = this.dateToControl.value;

    let dateFromIso: string | undefined;
    if (dateFrom) {
      const from = new Date(dateFrom);
      from.setHours(0, 0, 0, 0);
      dateFromIso = from.toISOString();
    }

    let dateToIso: string | undefined;
    if (dateTo) {
      const to = new Date(dateTo);
      to.setHours(23, 59, 59, 999); // Include the whole end day
      dateToIso = to.toISOString();
    }

    return {
      status: status !== "all" ? status : undefined,
      category: category !== "all" ? category : undefined,
      rating: rating !== "all" ? rating : undefined,
      search: this.searchTerm || undefined,
      dateFrom: dateFromIso,
      dateTo: dateToIso,
    };
  }

  get hasActiveFilters(): boolean {
    return (
      this.statusControl.value !== "all" ||
      this.categoryControl.value !== "all" ||
      this.ratingControl.value !== "all" ||
      !!this.dateFromControl.value ||
      !!this.dateToControl.value ||
      !!this.searchTerm
    );
  }

  clearFilters(): void {
    const opts = { emitEvent: false };
    this.statusControl.setValue("all", opts);
    this.categoryControl.setValue("all", opts);
    this.ratingControl.setValue("all", opts);
    this.dateFromControl.setValue(null, opts);
    this.dateToControl.setValue(null, opts);
    this.searchTerm = "";
    this.filterBar?.filterForm.reset(null, opts);
    this.applyFilters();
  }

  refreshData(): void {
    this.store.dispatch(new GetFeedbacks());
  }

  onPageChange(event: PageEvent): void {
    this.store.dispatch(new SetFeedbackPage(event.pageIndex + 1, event.pageSize));
  }

  hasRating(feedback: Feedback): boolean {
    return typeof feedback.rating === "number" && feedback.rating > 0;
  }

  isTruncated(comment?: string): boolean {
    return !!comment && comment.length > this.commentMaxLength;
  }

  truncate(comment?: string): string {
    if (!comment) return "";
    return this.isTruncated(comment)
      ? `${comment.slice(0, this.commentMaxLength).trimEnd()}…`
      : comment;
  }

  openComment(feedback: Feedback): void {
    if (!feedback.comment) return;
    this.dialog.open(FeedbackCommentDialogComponent, {
      data: { feedback },
    });
  }

  availableStatuses(feedback: Feedback): FeedbackStatus[] {
    return this.allStatuses.filter((status) => status !== feedback.status);
  }

  onChangeStatus(feedback: Feedback, status: FeedbackStatus): void {
    if (feedback.status === status) return;

    if (status === "resolved") {
      const dialogRef = this.dialog.open(ConfirmDialogComponent, {
        data: {
          title: "Marcar como resuelto",
          contentMessage: `¿Está seguro que desea marcar como "Resuelto" el feedback de ${feedback.clientName}?`,
          type: DialogType.CONFIRM_CHANGE,
          icon: "ph-check-circle",
          iconColor: "green",
          confirmButtonText: "Resolver",
        },
      });

      dialogRef.componentInstance.confirm.subscribe((confirmed: boolean) => {
        if (confirmed) {
          this.updateStatus(feedback, status);
        }
      });
      return;
    }

    this.updateStatus(feedback, status);
  }

  private updateStatus(feedback: Feedback, status: FeedbackStatus): void {
    // Success/error snackbars are handled in the state
    this.store.dispatch(new UpdateFeedbackStatus(feedback.id, status));
  }

  trackById(_: number, feedback: Feedback): string {
    return feedback.id;
  }
}
