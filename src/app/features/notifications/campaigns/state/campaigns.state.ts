import { HttpErrorResponse } from "@angular/common/http";
import { Injectable } from "@angular/core";
import { SnackBarService } from "@core/services/snackbar.service";
import { Action, Selector, State, StateContext } from "@ngxs/store";
import { EMPTY, Observable, catchError, finalize, tap, throwError } from "rxjs";
import {
  Campaign,
  CampaignDetail,
  CampaignRecipientDetail,
  CampaignSkipped,
} from "../interface/campaign.interface";
import {
  CampaignMutationResult,
  CampaignService,
  RecipientMutationResult,
} from "../services/campaign.service";
import {
  countRecipients,
  createdNotice,
  mergeRecipient,
  sortNewestFirst,
} from "../utils/campaign.util";
import {
  AddCampaignRecipients,
  ClearCreateCampaignResult,
  CloseCampaign,
  CreateCampaign,
  LoadCampaignDetail,
  LoadCampaigns,
  MarkCampaignRecipientSent,
  RemoveCampaignRecipient,
  ReopenCampaign,
  RestoreCampaignRecipient,
  UndoCampaignRecipientSent,
} from "./campaigns.actions";

export interface CampaignsStateModel {
  items: Campaign[];
  listLoading: boolean;
  listError: string | null;
  detail: CampaignDetail | null;
  detailLoading: boolean;
  detailError: string | null;
  creating: boolean;
  created: Campaign | null;
  skipped: CampaignSkipped[];
  /** Clients the last "agregar clientes" could not add. */
  addSkipped: CampaignSkipped[];
  /** Recipients whose undo the server rejected with 409: hide the action. */
  undoExpiredIds: string[];
  /** Recipients with a request in flight, to disable their buttons. */
  busyIds: string[];
}

export const CAMPAIGNS_DEFAULTS: CampaignsStateModel = {
  items: [],
  listLoading: false,
  listError: null,
  detail: null,
  detailLoading: false,
  detailError: null,
  creating: false,
  created: null,
  skipped: [],
  addSkipped: [],
  undoExpiredIds: [],
  busyIds: [],
};

/** The backend answers 409 "Campaign is closed" to any recipient change on a closed campaign. */
export function isCampaignClosedConflict(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    error.status === 409 &&
    /campaign is closed/i.test(String(error.error?.message ?? ""))
  );
}

export const CAMPAIGN_CLOSED_TITLE = "Notificación cerrada";
export const CAMPAIGN_CLOSED_MESSAGE =
  "La notificación está cerrada. Reabrila para seguir enviando o cambiar destinatarios.";

function isDetail(value: unknown): value is CampaignDetail {
  return (
    !!value &&
    typeof value === "object" &&
    "campaign" in value &&
    Array.isArray((value as CampaignDetail).recipients)
  );
}

@State<CampaignsStateModel>({
  name: "notificationCampaigns",
  defaults: CAMPAIGNS_DEFAULTS,
})
@Injectable({ providedIn: "root" })
export class CampaignsState {
  constructor(
    private campaignService: CampaignService,
    private snackbar: SnackBarService,
  ) {}

  @Selector()
  static items(state: CampaignsStateModel): Campaign[] {
    return state.items;
  }

  @Selector()
  static listLoading(state: CampaignsStateModel): boolean {
    return state.listLoading;
  }

  @Selector()
  static listError(state: CampaignsStateModel): string | null {
    return state.listError;
  }

  @Selector()
  static detail(state: CampaignsStateModel): CampaignDetail | null {
    return state.detail;
  }

  @Selector()
  static detailLoading(state: CampaignsStateModel): boolean {
    return state.detailLoading;
  }

  @Selector()
  static detailError(state: CampaignsStateModel): string | null {
    return state.detailError;
  }

  @Selector()
  static creating(state: CampaignsStateModel): boolean {
    return state.creating;
  }

  @Selector()
  static created(state: CampaignsStateModel): Campaign | null {
    return state.created;
  }

  @Selector()
  static skipped(state: CampaignsStateModel): CampaignSkipped[] {
    return state.skipped;
  }

  @Selector()
  static addSkipped(state: CampaignsStateModel): CampaignSkipped[] {
    return state.addSkipped;
  }

  @Selector()
  static undoExpiredIds(state: CampaignsStateModel): string[] {
    return state.undoExpiredIds;
  }

  @Selector()
  static busyIds(state: CampaignsStateModel): string[] {
    return state.busyIds;
  }

  @Action(LoadCampaigns)
  loadCampaigns(ctx: StateContext<CampaignsStateModel>, action: LoadCampaigns) {
    ctx.patchState({ listLoading: true, listError: null });
    return this.campaignService.list(action.query).pipe(
      tap((items) => ctx.patchState({ items: sortNewestFirst(items), listLoading: false })),
      catchError((error) => {
        ctx.patchState({
          listLoading: false,
          listError: "No pudimos cargar las notificaciones. Intentá nuevamente.",
        });
        return throwError(() => error);
      }),
    );
  }

  @Action(LoadCampaignDetail)
  loadDetail(ctx: StateContext<CampaignsStateModel>, action: LoadCampaignDetail) {
    const current = ctx.getState().detail;
    ctx.patchState({
      detailLoading: true,
      detailError: null,
      // Never show another campaign's recipients while this one loads.
      detail: current?.campaign.id === action.id ? current : null,
    });
    return this.campaignService.get(action.id).pipe(
      tap((detail) => {
        ctx.patchState({ detailLoading: false, undoExpiredIds: [] });
        this.applyDetail(ctx, detail);
      }),
      catchError((error) => {
        ctx.patchState({
          detailLoading: false,
          detailError:
            error?.status === 404
              ? "Esta notificación no existe."
              : "No pudimos cargar la notificación. Intentá nuevamente.",
        });
        return throwError(() => error);
      }),
    );
  }

  @Action(CreateCampaign)
  createCampaign(ctx: StateContext<CampaignsStateModel>, action: CreateCampaign) {
    ctx.patchState({ creating: true, created: null, skipped: [] });
    return this.campaignService.create(action.request).pipe(
      tap(({ campaign, skipped }) => {
        ctx.patchState({
          creating: false,
          created: campaign,
          skipped,
          items: sortNewestFirst([
            campaign,
            ...ctx.getState().items.filter((item) => item.id !== campaign.id),
          ]),
        });
        this.snackbar.showSuccess(createdNotice(campaign.counts.total), campaign.title);
      }),
      catchError((error) => {
        ctx.patchState({ creating: false });
        this.snackbar.showError(
          "Error",
          "No se pudo crear la notificación. Revisá los datos e intentá de nuevo.",
        );
        return throwError(() => error);
      }),
    );
  }

  @Action(ClearCreateCampaignResult)
  clearCreateResult(ctx: StateContext<CampaignsStateModel>) {
    ctx.patchState({ created: null, skipped: [] });
  }

  @Action(AddCampaignRecipients)
  addRecipients(ctx: StateContext<CampaignsStateModel>, action: AddCampaignRecipients) {
    ctx.patchState({ addSkipped: [] });
    return this.campaignService.addRecipients(action.campaignId, action.clientIds).pipe(
      tap(({ skipped, ...detail }) => {
        this.applyDetail(ctx, detail);
        ctx.patchState({ addSkipped: skipped ?? [] });
        this.snackbar.showSuccess("Clientes agregados", "La lista de destinatarios se actualizó");
      }),
      catchError((error) => {
        if (isCampaignClosedConflict(error)) {
          this.snackbar.showError(CAMPAIGN_CLOSED_TITLE, CAMPAIGN_CLOSED_MESSAGE);
          this.resync(ctx, action.campaignId);
          return EMPTY;
        }
        this.snackbar.showError("Error", "No se pudieron agregar los clientes.");
        return throwError(() => error);
      }),
    );
  }

  @Action(RemoveCampaignRecipient)
  removeRecipient(ctx: StateContext<CampaignsStateModel>, action: RemoveCampaignRecipient) {
    return this.runRecipientAction(
      ctx,
      action.recipientId,
      this.campaignService.removeRecipient(action.campaignId, action.recipientId),
      { status: "removed" },
      "No se pudo quitar al cliente.",
      action.campaignId,
      {
        title: "No se puede quitar",
        message: "Ya se le envió el mensaje. Deshacé el envío antes de quitarlo de la lista.",
      },
    );
  }

  @Action(RestoreCampaignRecipient)
  restoreRecipient(ctx: StateContext<CampaignsStateModel>, action: RestoreCampaignRecipient) {
    return this.runRecipientAction(
      ctx,
      action.recipientId,
      this.campaignService.restoreRecipient(action.campaignId, action.recipientId),
      { status: "pending" },
      "No se pudo restaurar al cliente.",
      action.campaignId,
    );
  }

  @Action(MarkCampaignRecipientSent)
  markSent(ctx: StateContext<CampaignsStateModel>, action: MarkCampaignRecipientSent) {
    return this.runRecipientAction(
      ctx,
      action.recipientId,
      this.campaignService.markSent(action.campaignId, action.recipientId),
      { status: "sent", sentAt: new Date().toISOString() },
      "No se pudo registrar el envío. Intentá de nuevo.",
      action.campaignId,
      {
        title: "No se puede registrar el envío",
        message: "Este cliente fue quitado de la lista. Restauralo para registrar el envío.",
      },
    );
  }

  @Action(UndoCampaignRecipientSent)
  undoSent(ctx: StateContext<CampaignsStateModel>, action: UndoCampaignRecipientSent) {
    this.setBusy(ctx, action.recipientId, true);
    return this.campaignService.undoSent(action.campaignId, action.recipientId).pipe(
      tap((result) => {
        this.applyRecipientResult(ctx, action.recipientId, result, {
          status: "pending",
          sentAt: null,
          sentBy: null,
        });
        this.snackbar.showSuccess("Envío deshecho", "El cliente volvió a pendientes");
      }),
      catchError((error) => {
        if (isCampaignClosedConflict(error)) {
          this.snackbar.showError(CAMPAIGN_CLOSED_TITLE, CAMPAIGN_CLOSED_MESSAGE);
          this.resync(ctx, action.campaignId);
          return EMPTY;
        }
        if (error instanceof HttpErrorResponse && error.status === 409) {
          // The window closed on the server: the send stands, only hide the action.
          ctx.patchState({
            undoExpiredIds: [...ctx.getState().undoExpiredIds, action.recipientId],
          });
          this.snackbar.showError(
            "No se puede deshacer",
            "Pasaron más de 10 minutos desde el envío.",
          );
          return EMPTY;
        }
        this.snackbar.showError("Error", "No se pudo deshacer el envío. Intentá de nuevo.");
        return throwError(() => error);
      }),
      finalize(() => this.setBusy(ctx, action.recipientId, false)),
    );
  }

  @Action(CloseCampaign)
  close(ctx: StateContext<CampaignsStateModel>, action: CloseCampaign) {
    return this.runCampaignAction(
      ctx,
      action.campaignId,
      this.campaignService.close(action.campaignId),
      "closed",
      "Notificación cerrada",
      "No se pudo cerrar la notificación.",
    );
  }

  @Action(ReopenCampaign)
  reopen(ctx: StateContext<CampaignsStateModel>, action: ReopenCampaign) {
    return this.runCampaignAction(
      ctx,
      action.campaignId,
      this.campaignService.reopen(action.campaignId),
      "open",
      "Notificación reabierta",
      "No se pudo reabrir la notificación.",
    );
  }

  private runRecipientAction(
    ctx: StateContext<CampaignsStateModel>,
    recipientId: string,
    request: Observable<RecipientMutationResult>,
    fallback: Partial<CampaignRecipientDetail>,
    errorMessage: string,
    campaignId: string,
    conflict?: { title: string; message: string },
  ) {
    this.setBusy(ctx, recipientId, true);
    return request.pipe(
      tap((result) => this.applyRecipientResult(ctx, recipientId, result, fallback)),
      catchError((error) => {
        if (isCampaignClosedConflict(error)) {
          this.snackbar.showError(CAMPAIGN_CLOSED_TITLE, CAMPAIGN_CLOSED_MESSAGE);
          this.resync(ctx, campaignId);
          return EMPTY;
        }
        if (conflict && error instanceof HttpErrorResponse && error.status === 409) {
          // The recipient changed under us (e.g. another staff member): explain
          // it, resync the list and keep the queue usable instead of failing.
          this.snackbar.showError(conflict.title, conflict.message);
          this.resync(ctx, campaignId);
          return EMPTY;
        }
        this.snackbar.showError("Error", errorMessage);
        return throwError(() => error);
      }),
      finalize(() => this.setBusy(ctx, recipientId, false)),
    );
  }

  private runCampaignAction(
    ctx: StateContext<CampaignsStateModel>,
    campaignId: string,
    request: Observable<CampaignMutationResult>,
    fallbackStatus: Campaign["status"],
    successTitle: string,
    errorMessage: string,
  ) {
    return request.pipe(
      tap((result) => {
        if (isDetail(result)) {
          this.applyDetail(ctx, result);
        } else {
          const returned =
            result && "campaign" in result ? result.campaign : (result as Campaign | null);
          this.patchCampaign(ctx, campaignId, {
            ...(returned && returned.id === campaignId ? returned : {}),
            status: returned?.status ?? fallbackStatus,
          });
        }
        this.snackbar.showSuccess(successTitle, "");
      }),
      catchError((error) => {
        this.snackbar.showError("Error", errorMessage);
        return throwError(() => error);
      }),
    );
  }

  /** Applies whatever a recipient mutation returned, falling back to the expected change. */
  private applyRecipientResult(
    ctx: StateContext<CampaignsStateModel>,
    recipientId: string,
    result: RecipientMutationResult,
    fallback: Partial<CampaignRecipientDetail>,
  ): void {
    if (isDetail(result)) {
      this.applyDetail(ctx, result);
      return;
    }
    const recipient =
      result && "recipient" in result
        ? result.recipient
        : (result as Partial<CampaignRecipientDetail> | null);
    const update = recipient && recipient.id === recipientId ? recipient : fallback;

    const detail = ctx.getState().detail;
    if (!detail) return;
    const recipients = detail.recipients.map((item) =>
      item.id === recipientId ? mergeRecipient(item, update) : item,
    );
    this.applyDetail(ctx, { campaign: detail.campaign, recipients });
  }

  /** Stores a detail and keeps the list row's counts and status in step. */
  private applyDetail(ctx: StateContext<CampaignsStateModel>, detail: CampaignDetail): void {
    const campaign: Campaign = { ...detail.campaign, counts: countRecipients(detail.recipients) };
    ctx.patchState({
      detail: { campaign, recipients: detail.recipients },
      items: ctx
        .getState()
        .items.map((item) => (item.id === campaign.id ? { ...item, ...campaign } : item)),
    });
  }

  private patchCampaign(
    ctx: StateContext<CampaignsStateModel>,
    campaignId: string,
    patch: Partial<Campaign>,
  ): void {
    const state = ctx.getState();
    const detail =
      state.detail?.campaign.id === campaignId
        ? { ...state.detail, campaign: { ...state.detail.campaign, ...patch } }
        : state.detail;
    ctx.patchState({
      detail,
      items: state.items.map((item) => (item.id === campaignId ? { ...item, ...patch } : item)),
    });
    if (detail && detail.campaign.id === campaignId) {
      // Counts always follow the recipients actually loaded.
      this.applyDetail(ctx, detail);
    }
  }

  /** Reloads the detail quietly so the queue reflects the server again. */
  private resync(ctx: StateContext<CampaignsStateModel>, campaignId: string): void {
    this.campaignService
      .get(campaignId)
      .pipe(catchError(() => EMPTY))
      .subscribe((detail) => {
        if (ctx.getState().detail?.campaign.id === campaignId) this.applyDetail(ctx, detail);
      });
  }

  private setBusy(ctx: StateContext<CampaignsStateModel>, id: string, busy: boolean): void {
    const others = ctx.getState().busyIds.filter((item) => item !== id);
    ctx.patchState({ busyIds: busy ? [...others, id] : others });
  }
}
