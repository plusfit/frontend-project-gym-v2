import { Action, Selector, State, StateContext } from "@ngxs/store";
import { Injectable } from "@angular/core";
import { Observable, catchError, tap, throwError } from "rxjs";

import { FeedbackStateModel } from "./feedback.model";
import { FeedbackService } from "../services/feedback.service";
import { SnackBarService } from "@core/services/snackbar.service";
import {
  GetFeedbacks,
  SetFeedbackFilters,
  SetFeedbackPage,
  UpdateFeedbackStatus,
} from "./feedback.actions";
import {
  Feedback,
  FeedbackFilters,
  FeedbackResponse,
  FeedbackStatusUpdateResponse,
  FEEDBACK_STATUS_LABELS,
} from "../interfaces/feedback.interface";

const DEFAULT_FILTERS: FeedbackFilters = {
  page: 1,
  limit: 10,
};

@State<FeedbackStateModel>({
  name: "feedback",
  defaults: {
    loading: false,
    feedbacks: [],
    total: 0,
    currentPage: 0,
    pageSize: 10,
    pageCount: 0,
    filters: DEFAULT_FILTERS,
    updatingId: null,
    error: null,
    hasError: false,
    errorMessage: "",
  },
})
@Injectable({
  providedIn: "root",
})
export class FeedbackState {
  @Selector()
  static getFeedbacks(state: FeedbackStateModel): Feedback[] {
    return state.feedbacks ?? [];
  }

  @Selector()
  static getTotal(state: FeedbackStateModel): number {
    return state.total ?? 0;
  }

  @Selector()
  static isLoading(state: FeedbackStateModel): boolean {
    return state.loading ?? false;
  }

  @Selector()
  static getCurrentPage(state: FeedbackStateModel): number {
    return state.currentPage ?? 0;
  }

  @Selector()
  static getPageSize(state: FeedbackStateModel): number {
    return state.pageSize ?? 10;
  }

  @Selector()
  static getFilters(state: FeedbackStateModel): FeedbackFilters {
    return state.filters ?? DEFAULT_FILTERS;
  }

  @Selector()
  static getUpdatingId(state: FeedbackStateModel): string | null {
    return state.updatingId ?? null;
  }

  @Selector()
  static hasError(state: FeedbackStateModel): boolean {
    return state.hasError ?? false;
  }

  @Selector()
  static getErrorMessage(state: FeedbackStateModel): string {
    return state.errorMessage ?? "";
  }

  constructor(
    private feedbackService: FeedbackService,
    private snackBarService: SnackBarService
  ) { }

  @Action(GetFeedbacks, { cancelUncompleted: true })
  getFeedbacks(
    ctx: StateContext<FeedbackStateModel>,
    { filters }: GetFeedbacks
  ): Observable<FeedbackResponse> {
    const currentFilters = filters ?? ctx.getState().filters ?? DEFAULT_FILTERS;

    ctx.patchState({
      loading: true,
      hasError: false,
      errorMessage: "",
      filters: currentFilters,
    });

    return this.feedbackService.getFeedbacks(currentFilters).pipe(
      tap((response: FeedbackResponse) => {
        const inner = response?.data;
        const pagination = inner?.pagination;
        ctx.patchState({
          feedbacks: inner?.data ?? [],
          total: pagination?.totalCount ?? 0,
          currentPage: (pagination?.currentPage ?? 1) - 1, // Material paginator uses 0-based indexing
          pageSize: pagination?.limit ?? currentFilters.limit,
          pageCount: pagination?.totalPages ?? 0,
          loading: false,
        });
      }),
      catchError((error) => {
        ctx.patchState({
          error,
          loading: false,
          hasError: true,
          errorMessage: "Error al cargar el feedback. Por favor, inténtelo de nuevo.",
          feedbacks: [],
          total: 0,
        });
        this.snackBarService.showError("Error", "Error al cargar el feedback de clientes");
        return throwError(() => error);
      })
    );
  }

  @Action(SetFeedbackFilters)
  setFilters(
    ctx: StateContext<FeedbackStateModel>,
    { filters }: SetFeedbackFilters
  ) {
    const current = ctx.getState().filters ?? DEFAULT_FILTERS;
    const newFilters: FeedbackFilters = {
      ...current,
      ...filters,
      page: 1, // Reset to first page when filters change
    };
    ctx.patchState({ filters: newFilters });
    return ctx.dispatch(new GetFeedbacks(newFilters));
  }

  @Action(SetFeedbackPage)
  setPage(
    ctx: StateContext<FeedbackStateModel>,
    { page, limit }: SetFeedbackPage
  ) {
    const current = ctx.getState().filters ?? DEFAULT_FILTERS;
    const newFilters: FeedbackFilters = {
      ...current,
      page,
      limit: limit ?? current.limit,
    };
    ctx.patchState({ filters: newFilters });
    return ctx.dispatch(new GetFeedbacks(newFilters));
  }

  @Action(UpdateFeedbackStatus)
  updateStatus(
    ctx: StateContext<FeedbackStateModel>,
    { feedbackId, status }: UpdateFeedbackStatus
  ): Observable<FeedbackStatusUpdateResponse> {
    ctx.patchState({ updatingId: feedbackId });

    return this.feedbackService.updateStatus(feedbackId, status).pipe(
      tap((response: FeedbackStatusUpdateResponse) => {
        const updated = response?.data?.data;
        const feedbacks = ctx.getState().feedbacks ?? [];

        // Update the item in place
        const updatedFeedbacks = feedbacks.map((feedback) =>
          feedback.id === feedbackId
            ? { ...feedback, ...(updated ?? {}), status }
            : feedback
        );

        ctx.patchState({
          feedbacks: updatedFeedbacks,
          updatingId: null,
        });

        this.snackBarService.showSuccess(
          "Éxito",
          `Feedback marcado como "${FEEDBACK_STATUS_LABELS[status]}"`
        );
      }),
      catchError((error) => {
        console.error("Error updating feedback status:", error);
        ctx.patchState({ updatingId: null });
        this.snackBarService.showBackendError(
          error,
          "Error al actualizar el estado del feedback",
          "update"
        );
        return throwError(() => error);
      })
    );
  }
}
