import { Injectable } from "@angular/core";
import { SnackBarService } from "@core/services/snackbar.service";
import { Action, Selector, State, StateContext } from "@ngxs/store";
import { HttpErrorResponse } from "@angular/common/http";
import { EMPTY, catchError, tap, throwError } from "rxjs";
import { NotificationStatus } from "../enums/notifications.enum";
import { ClientLastContact, NotificationData, NotificationSummary } from "../interface/notifications.interface";
import { NotificationService } from "../services/notification.service";
import {
    GetNotifications,
    GetNotificationById,
    UpdateNotificationStatus,
    DeleteNotification,
    MarkNotificationSent,
    UndoNotificationSent,
    GetClientLastContact,
} from "./notifications.actions";
import { NotificationsStateModel } from "./notifications.model";

@State<NotificationsStateModel>({
    name: "notifications",
    defaults: {
        notifications: [],
        selectedNotification: undefined,
        total: 0,
        loading: false,
        error: null,
        currentPage: 0,
        pageSize: 0,
        pageCount: 0,
        summary: null,
        undoExpiredIds: [],
        clientLastContact: null,
        clientLastContactLoading: false,
    },
})
@Injectable({
    providedIn: "root",
})
export class NotificationsState {
    @Selector()
    static getNotifications(state: NotificationsStateModel): NotificationData[] {
        return state.notifications ?? [];
    }

    @Selector()
    static getTotal(state: NotificationsStateModel) {
        return state.total ?? 0;
    }

    @Selector()
    static isLoading(state: NotificationsStateModel) {
        return state.loading ?? false;
    }

    @Selector()
    static getSelectedNotification(state: NotificationsStateModel) {
        return state.selectedNotification ?? {};
    }

    @Selector()
    static getSummary(state: NotificationsStateModel): NotificationSummary | null {
        return state.summary ?? null;
    }

    @Selector()
    static getUndoExpiredIds(state: NotificationsStateModel): string[] {
        return state.undoExpiredIds ?? [];
    }

    @Selector()
    static getClientLastContact(state: NotificationsStateModel): ClientLastContact | null {
        return state.clientLastContact ?? null;
    }

    @Selector()
    static isClientLastContactLoading(state: NotificationsStateModel): boolean {
        return state.clientLastContactLoading ?? false;
    }

    constructor(
        private notificationService: NotificationService,
        private snackbar: SnackBarService,
    ) { }

    @Action(GetNotifications)
    getNotifications(
        ctx: StateContext<NotificationsStateModel>,
        action: GetNotifications,
    ) {
        ctx.patchState({ loading: true, page: action.payload });

        return this.notificationService
            .getNotificationsByFilters(action.payload)
            .pipe(
                tap((response) => {
                    ctx.patchState({
                        notifications: response.data.data,
                        total: response.data.total,
                        currentPage: response.data.page,
                        pageSize: response.data.limit,
                        summary: response.data.summary ?? response.summary ?? null,
                        undoExpiredIds: [],
                        loading: false,
                    });
                }),
                catchError((error) => {
                    ctx.patchState({ loading: false, error });
                    this.snackbar.showError("Error", "Error al cargar notificaciones");
                    return throwError(() => error);
                }),
            );
    }

    @Action(GetNotificationById)
    getNotificationById(
        ctx: StateContext<NotificationsStateModel>,
        action: GetNotificationById,
    ) {
        ctx.patchState({ loading: true });

        return this.notificationService.getNotificationById(action.id).pipe(
            tap((response) => {
                ctx.patchState({
                    selectedNotification: response.data,
                    loading: false,
                });
            }),
            catchError((error) => {
                ctx.patchState({ loading: false, error });
                this.snackbar.showError("Error", "Error al cargar la notificación");
                return throwError(() => error);
            }),
        );
    }

    @Action(UpdateNotificationStatus)
    updateNotificationStatus(
        ctx: StateContext<NotificationsStateModel>,
        action: UpdateNotificationStatus,
    ) {
        ctx.patchState({ loading: true });

        return this.notificationService
            .updateNotificationStatus(action.id, action.status)
            .pipe(
                tap((response) => {
                    const state = ctx.getState();
                    const notifications = state.notifications?.map((notification) =>
                        notification._id === action.id
                            ? { ...notification, status: action.status }
                            : notification,
                    );

                    ctx.patchState({
                        notifications,
                        loading: false,
                    });

                    this.snackbar.showSuccess(
                        "Éxito",
                        "Estado de la notificación actualizado",
                    );
                }),
                catchError((error) => {
                    ctx.patchState({ loading: false, error });
                    this.snackbar.showError(
                        "Error",
                        "Error al actualizar el estado de la notificación",
                    );
                    return throwError(() => error);
                }),
            );
    }

    @Action(DeleteNotification)
    deleteNotification(
        ctx: StateContext<NotificationsStateModel>,
        action: DeleteNotification,
    ) {
        ctx.patchState({ loading: true });

        return this.notificationService.deleteNotification(action.id).pipe(
            tap((response) => {
                const state = ctx.getState();
                const notifications = state.notifications?.filter(
                    (notification) => notification._id !== action.id,
                );

                ctx.patchState({
                    notifications,
                    total: (state.total ?? 0) - 1,
                    loading: false,
                });

                this.snackbar.showSuccess("Éxito", "Notificación eliminada");
            }),
            catchError((error) => {
                ctx.patchState({ loading: false, error });
                this.snackbar.showError("Error", "Error al eliminar la notificación");
                return throwError(() => error);
            }),
        );
    }

    @Action(MarkNotificationSent)
    markNotificationSent(
        ctx: StateContext<NotificationsStateModel>,
        action: MarkNotificationSent,
    ) {
        return this.notificationService.markSent(action.id).pipe(
            tap((updated) => this.applyUpdate(ctx, action.id, updated)),
            catchError((error) => {
                ctx.patchState({ error });
                this.snackbar.showError(
                    "Error",
                    "No se pudo registrar el envío. Inténtalo de nuevo.",
                );
                return throwError(() => error);
            }),
        );
    }

    @Action(UndoNotificationSent)
    undoNotificationSent(
        ctx: StateContext<NotificationsStateModel>,
        action: UndoNotificationSent,
    ) {
        return this.notificationService.undoSent(action.id).pipe(
            tap((updated) => {
                this.applyUpdate(ctx, action.id, updated);
                this.snackbar.showSuccess("Envío deshecho", "La notificación volvió a pendientes");
            }),
            catchError((error) => {
                if (error instanceof HttpErrorResponse && error.status === 409) {
                    // The window closed on the server: the send stands, so only hide the action.
                    const expired = ctx.getState().undoExpiredIds ?? [];
                    ctx.patchState({ undoExpiredIds: [...expired, action.id] });
                    this.snackbar.showError(
                        "No se puede deshacer",
                        "Pasaron más de 10 minutos desde el envío.",
                    );
                    return EMPTY;
                }
                ctx.patchState({ error });
                this.snackbar.showError("Error", "No se pudo deshacer el envío. Inténtalo de nuevo.");
                return throwError(() => error);
            }),
        );
    }

    @Action(GetClientLastContact)
    getClientLastContact(
        ctx: StateContext<NotificationsStateModel>,
        action: GetClientLastContact,
    ) {
        ctx.patchState({ clientLastContact: null, clientLastContactLoading: true });

        return this.notificationService.getClientLastContact(action.clientId).pipe(
            tap((lastContact) => {
                ctx.patchState({ clientLastContact: lastContact, clientLastContactLoading: false });
            }),
            catchError((error) => {
                // Secondary info on the profile: degrade to "no data" instead of a blocking error.
                ctx.patchState({ clientLastContact: null, clientLastContactLoading: false, error });
                return EMPTY;
            }),
        );
    }

    /**
     * Replaces one item with the backend's copy and keeps the summary in step,
     * without refetching, so the queue does not jump while staff works through it.
     */
    private applyUpdate(
        ctx: StateContext<NotificationsStateModel>,
        id: string,
        updated: NotificationData,
    ): void {
        const state = ctx.getState();
        const previous = state.notifications?.find((item) => item._id === id);
        const notifications = state.notifications?.map((item) => {
            if (item._id !== id) return item;
            return {
                ...item,
                ...updated,
                // The mutation response may not populate the client nor carry the list-only field.
                clientId:
                    typeof updated?.clientId === "object" && updated.clientId
                        ? updated.clientId
                        : item.clientId,
                clientLastContact: item.clientLastContact,
            };
        });

        const wasSent = previous?.status === NotificationStatus.COMPLETED;
        const isSentNow = updated?.status === NotificationStatus.COMPLETED;
        let summary = state.summary ?? null;
        if (summary && previous && wasSent !== isSentNow) {
            const delta = isSentNow ? 1 : -1;
            summary = {
                ...summary,
                sent: Math.max(0, summary.sent + delta),
                pending: Math.max(0, summary.pending - delta),
            };
        }

        ctx.patchState({ notifications, summary });
    }
}
