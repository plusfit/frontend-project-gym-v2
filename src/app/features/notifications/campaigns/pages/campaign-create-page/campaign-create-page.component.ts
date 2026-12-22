import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from "@angular/core";
import { FormsModule, NgModel } from "@angular/forms";
import { Router, RouterLink } from "@angular/router";
import { Store } from "@ngxs/store";
import { Subject, of } from "rxjs";
import { catchError, takeUntil } from "rxjs/operators";
import { NAME_TOKEN, insertToken, interpolateName } from "../../../models/message-template";
import { WhatsAppFormatPipe } from "../../../pipes/whatsapp-format.pipe";
import {
  RecipientPickerComponent,
  RecipientPickerValue,
} from "../../components/recipient-picker/recipient-picker.component";
import {
  Campaign,
  CampaignReason,
  CampaignSkipped,
  CreateCampaignRequest,
} from "../../interface/campaign.interface";
import { ClearCreateCampaignResult, CreateCampaign } from "../../state/campaigns.actions";
import { CampaignsState } from "../../state/campaigns.state";
import {
  CAMPAIGN_REASONS,
  reasonLabel,
  skipReasonLabel,
  unreachableHint,
} from "../../utils/campaign.util";

/**
 * "Nueva notificación": title, reason, default message with {nombre} and the
 * recipients, picked with the bulk-send filters or one by one. The recipient
 * list is snapshotted by the backend when the notification is created.
 */
@Component({
  selector: "app-campaign-create-page",
  standalone: true,
  imports: [FormsModule, RouterLink, RecipientPickerComponent, WhatsAppFormatPipe],
  templateUrl: "./campaign-create-page.component.html",
  styleUrls: [
    "../../../components/bulk-send/bulk-send.component.css",
    "../campaign-shared.css",
    "./campaign-create-page.component.css",
  ],
})
export class CampaignCreatePageComponent implements OnInit, OnDestroy {
  readonly NAME_TOKEN = NAME_TOKEN;
  readonly reasons = CAMPAIGN_REASONS.map((value) => ({ value, label: reasonLabel(value) }));

  @ViewChild("composeArea") composeArea?: ElementRef<HTMLTextAreaElement>;
  @ViewChild("titleField") titleField?: NgModel;
  @ViewChild("reasonField") reasonField?: NgModel;
  @ViewChild("messageField") messageField?: NgModel;

  /** The result replaces the form, so focus moves there instead of being lost. */
  @ViewChild("resultTitle") set resultTitle(heading: ElementRef<HTMLElement> | undefined) {
    heading?.nativeElement.focus();
  }

  title = "";
  reason: CampaignReason | "" = "";
  message = "";
  recipients: RecipientPickerValue | null = null;

  creating = false;
  created: Campaign | null = null;
  skipped: CampaignSkipped[] = [];

  private readonly destroy$ = new Subject<void>();

  constructor(
    private store: Store,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.store.dispatch(new ClearCreateCampaignResult());
    this.store
      .select(CampaignsState.creating)
      .pipe(takeUntil(this.destroy$))
      .subscribe((creating) => {
        this.creating = !!creating;
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onRecipientsChange(value: RecipientPickerValue): void {
    this.recipients = value;
  }

  /** The preview uses a sample name, exactly as each client will read it. */
  get previewMessage(): string {
    return interpolateName(this.message, "Ana");
  }

  get recipientCount(): number {
    return this.recipients?.count ?? 0;
  }

  /** What still blocks the creation, in the order of the screen. */
  get missingFields(): string[] {
    const missing: string[] = [];
    if (this.title.trim().length === 0) missing.push("título");
    if (this.reason === "") missing.push("motivo");
    if (this.message.trim().length === 0) missing.push("mensaje");
    if (this.recipientCount === 0) missing.push("destinatarios");
    return missing;
  }

  get canCreate(): boolean {
    return !this.creating && this.missingFields.length === 0;
  }

  /** Field errors appear once the person leaves the field, never on arrival. */
  get showTitleError(): boolean {
    return !!this.titleField?.touched && this.title.trim().length === 0;
  }

  get showReasonError(): boolean {
    return !!this.reasonField?.touched && this.reason === "";
  }

  get showMessageError(): boolean {
    return !!this.messageField?.touched && this.message.trim().length === 0;
  }

  insertNameToken(): void {
    const area = this.composeArea?.nativeElement;
    const start = area?.selectionStart ?? this.message.length;
    const end = area?.selectionEnd ?? this.message.length;
    const { text, cursor } = insertToken(this.message, NAME_TOKEN, start, end);
    this.message = text;
    if (area) {
      queueMicrotask(() => {
        area.focus();
        area.setSelectionRange(cursor, cursor);
      });
    }
  }

  /** Sends either the filters or the exact client ids, never both. */
  buildRequest(): CreateCampaignRequest | null {
    if (!this.recipients || this.reason === "") return null;
    const base = {
      title: this.title.trim(),
      reason: this.reason,
      messageTemplate: this.message,
    };
    return this.recipients.mode === "filters"
      ? { ...base, filters: this.recipients.filters }
      : { ...base, clientIds: this.recipients.clientIds };
  }

  create(): void {
    if (!this.canCreate) return;
    const request = this.buildRequest();
    if (!request) return;

    this.store
      .dispatch(new CreateCampaign(request))
      .pipe(catchError(() => of(null)))
      .subscribe((result) => {
        if (result === null) return;
        this.created = this.store.selectSnapshot(CampaignsState.created);
        this.skipped = this.store.selectSnapshot(CampaignsState.skipped);
      });
  }

  goToDetail(): void {
    if (!this.created) return;
    this.router.navigate(["/notificaciones", this.created.id]);
  }

  skipReasonLabel = skipReasonLabel;
  readonly unreachableHint = unreachableHint;
}
