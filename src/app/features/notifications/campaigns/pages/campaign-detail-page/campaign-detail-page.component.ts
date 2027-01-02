import { DatePipe } from "@angular/common";
import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from "@angular/core";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { financeAccess } from "@core/guards/finance.guard";
import { SnackBarService } from "@core/services/snackbar.service";
import { Store } from "@ngxs/store";
import { Subject, interval, of } from "rxjs";
import { catchError, takeUntil } from "rxjs/operators";
import { WhatsAppFormatPipe } from "../../../pipes/whatsapp-format.pipe";
import {
  RecipientPickerComponent,
  RecipientPickerValue,
} from "../../components/recipient-picker/recipient-picker.component";
import {
  Campaign,
  CampaignDetail,
  CampaignRecipientDetail,
  CampaignSkipped,
} from "../../interface/campaign.interface";
import {
  AddCampaignRecipients,
  ClearCreateCampaignResult,
  CloseCampaign,
  LoadCampaignDetail,
  MarkCampaignRecipientSent,
  RemoveCampaignRecipient,
  ReopenCampaign,
  RestoreCampaignRecipient,
  UndoCampaignRecipientSent,
} from "../../state/campaigns.actions";
import { CampaignsState } from "../../state/campaigns.state";
import {
  RECENT_CONTACT_DAYS,
  canUndo,
  contactedLabel,
  findNextPending,
  isRecentContact,
  progressLabel,
  progressPercent,
  reasonLabel,
  skipReasonLabel,
  sourceLabel,
  statusLabel,
} from "../../utils/campaign.util";

/** How often the undo buttons and "hace N días" badges re-check the clock. */
const CLOCK_TICK_MS = 15_000;

/**
 * The send queue of one notification: Enviar opens WhatsApp Web with the
 * prepared message and records the send; Deshacer works for 10 minutes;
 * Siguiente jumps to the next pending client.
 */
@Component({
  selector: "app-campaign-detail-page",
  standalone: true,
  imports: [DatePipe, RouterLink, RecipientPickerComponent, WhatsAppFormatPipe],
  templateUrl: "./campaign-detail-page.component.html",
  styleUrls: ["../campaign-shared.css", "./campaign-detail-page.component.css"],
})
export class CampaignDetailPageComponent implements OnInit, OnDestroy {
  readonly recentContactDays = RECENT_CONTACT_DAYS;
  readonly canViewFinances = financeAccess();

  campaignId = "";
  detail: CampaignDetail | null = null;
  loading = false;
  error: string | null = null;
  activeId: string | null = null;
  now = new Date();

  addingOpen = false;
  /** Clients the creation or the last "agregar clientes" left out, shown until dismissed. */
  addSkipped: CampaignSkipped[] = [];
  toAdd: RecipientPickerValue | null = null;
  adding = false;

  /** Arriving from the creation form, focus moves here instead of being lost. */
  @ViewChild("detailTitle") set detailTitle(heading: ElementRef<HTMLElement> | undefined) {
    if (!heading || !this.justCreated) return;
    this.justCreated = false;
    heading.nativeElement.focus();
  }

  private justCreated = false;
  private undoExpired = new Set<string>();
  private busy = new Set<string>();
  private readonly destroy$ = new Subject<void>();

  constructor(
    private route: ActivatedRoute,
    private store: Store,
    private snackbar: SnackBarService,
  ) {}

  ngOnInit(): void {
    this.store
      .select(CampaignsState.detail)
      .pipe(takeUntil(this.destroy$))
      .subscribe((detail) => {
        this.detail = detail;
      });
    this.store
      .select(CampaignsState.detailLoading)
      .pipe(takeUntil(this.destroy$))
      .subscribe((loading) => {
        this.loading = !!loading;
      });
    this.store
      .select(CampaignsState.detailError)
      .pipe(takeUntil(this.destroy$))
      .subscribe((error) => {
        this.error = error;
      });
    this.store
      .select(CampaignsState.undoExpiredIds)
      .pipe(takeUntil(this.destroy$))
      .subscribe((ids) => {
        this.undoExpired = new Set(ids ?? []);
      });
    this.store
      .select(CampaignsState.busyIds)
      .pipe(takeUntil(this.destroy$))
      .subscribe((ids) => {
        this.busy = new Set(ids ?? []);
      });

    interval(CLOCK_TICK_MS)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.now = new Date();
      });

    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe((params) => {
      this.campaignId = params.get("id") ?? "";
      this.activeId = null;
      this.takeCreateResult();
      if (this.campaignId) this.reload();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Reads the creation result once, and only for the notification just created. */
  private takeCreateResult(): void {
    this.justCreated = this.store.selectSnapshot(CampaignsState.created)?.id === this.campaignId;
    this.addSkipped = this.justCreated ? this.store.selectSnapshot(CampaignsState.skipped) : [];
    this.store.dispatch(new ClearCreateCampaignResult());
  }

  /** The detail in the store may still be the previous campaign while loading. */
  get campaign(): Campaign | null {
    return this.detail?.campaign.id === this.campaignId ? this.detail.campaign : null;
  }

  /** A closed campaign is read-only until it is reopened. */
  get isClosed(): boolean {
    return this.campaign?.status === "closed";
  }

  get recipients(): CampaignRecipientDetail[] {
    return this.campaign ? (this.detail?.recipients ?? []) : [];
  }

  get existingClientIds(): string[] {
    return this.recipients.map((recipient) => recipient.clientId);
  }

  reload(): void {
    this.store
      .dispatch(new LoadCampaignDetail(this.campaignId))
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  /**
   * Opens WhatsApp Web with the prepared text and records the send right away.
   * window.open runs first, inside the click, so popup blockers allow it.
   */
  send(recipient: CampaignRecipientDetail): void {
    if (this.isClosed) return;
    if (!recipient.waLink) {
      this.snackbar.showError("Error", "El cliente no tiene un número de teléfono válido");
      return;
    }
    window.open(recipient.waLink, "_blank");
    this.activeId = recipient.id;
    this.dispatchQuietly(new MarkCampaignRecipientSent(this.campaignId, recipient.id));
  }

  undo(recipient: CampaignRecipientDetail): void {
    if (this.isClosed) return;
    this.dispatchQuietly(new UndoCampaignRecipientSent(this.campaignId, recipient.id));
  }

  remove(recipient: CampaignRecipientDetail): void {
    if (this.isClosed) return;
    this.dispatchQuietly(new RemoveCampaignRecipient(this.campaignId, recipient.id));
  }

  restore(recipient: CampaignRecipientDetail): void {
    if (this.isClosed) return;
    this.dispatchQuietly(new RestoreCampaignRecipient(this.campaignId, recipient.id));
  }

  /** Moves to the next pending client in list order and brings it into view. */
  next(): void {
    const nextItem = findNextPending(this.recipients, this.activeId);
    if (!nextItem) {
      this.snackbar.showSuccess("Listo", "No quedan clientes pendientes");
      return;
    }
    this.activeId = nextItem.id;
    const element = document.getElementById(this.itemDomId(nextItem));
    element?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    element?.querySelector<HTMLButtonElement>("[data-send-button]")?.focus();
  }

  toggleClosed(): void {
    const campaign = this.campaign;
    if (!campaign) return;
    this.dispatchQuietly(
      campaign.status === "closed"
        ? new ReopenCampaign(campaign.id)
        : new CloseCampaign(campaign.id),
    );
  }

  openAdd(): void {
    if (this.isClosed) return;
    this.addingOpen = true;
    this.toAdd = null;
    this.addSkipped = [];
  }

  dismissAddSkipped(): void {
    this.addSkipped = [];
  }

  cancelAdd(): void {
    this.addingOpen = false;
    this.toAdd = null;
  }

  onAddChange(value: RecipientPickerValue): void {
    this.toAdd = value;
  }

  get newClientIds(): string[] {
    const existing = new Set(this.existingClientIds);
    return (this.toAdd?.clientIds ?? []).filter((id) => !existing.has(id));
  }

  addClients(): void {
    const ids = this.newClientIds;
    if (ids.length === 0 || this.adding || this.isClosed) return;
    this.adding = true;
    this.store
      .dispatch(new AddCampaignRecipients(this.campaignId, ids))
      .pipe(catchError(() => of(null)))
      .subscribe((result) => {
        this.adding = false;
        if (result === null) return;
        this.addSkipped = this.store.selectSnapshot(CampaignsState.addSkipped);
        this.cancelAdd();
      });
  }

  canUndo(recipient: CampaignRecipientDetail): boolean {
    return !this.undoExpired.has(recipient.id) && canUndo(recipient, this.now);
  }

  isBusy(recipient: CampaignRecipientDetail): boolean {
    return this.busy.has(recipient.id);
  }

  isRecentContact(recipient: CampaignRecipientDetail): boolean {
    return isRecentContact(recipient.flags?.lastContact, this.now);
  }

  contactedLabel(recipient: CampaignRecipientDetail): string | null {
    return contactedLabel(recipient.flags?.lastContact, this.now);
  }

  itemDomId(recipient: CampaignRecipientDetail): string {
    return `recipient-${recipient.id}`;
  }

  reasonLabel = reasonLabel;
  skipReasonLabel = skipReasonLabel;
  sourceLabel = sourceLabel;
  statusLabel = statusLabel;
  progressLabel = progressLabel;
  progressPercent = progressPercent;

  /** Errors already surface through the state's snackbar; nothing else to do here. */
  private dispatchQuietly(action: object): void {
    this.store
      .dispatch(action)
      .pipe(catchError(() => of(null)))
      .subscribe();
  }
}
