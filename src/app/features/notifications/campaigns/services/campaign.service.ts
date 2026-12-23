import { HttpClient, HttpParams } from "@angular/common/http";
import { Injectable } from "@angular/core";
import { Observable } from "rxjs";
import { map } from "rxjs/operators";
import { environment } from "../../../../../environments/environment";
import {
  AddRecipientsResponse,
  Campaign,
  CampaignDetail,
  CampaignListQuery,
  CampaignRecipientDetail,
  CreateCampaignRequest,
  CreateCampaignResponse,
} from "../interface/campaign.interface";

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
}

type MaybeEnvelope<T> = T | ApiEnvelope<T>;

/**
 * The API wraps most payloads in { success, data }; accept both the wrapped and
 * the bare shape so the admin does not depend on which one an endpoint uses.
 */
export function unwrapEnvelope<T>(response: MaybeEnvelope<T> | null): T {
  if (response && typeof response === "object" && "success" in response && "data" in response) {
    return (response as ApiEnvelope<T>).data;
  }
  return response as T;
}

/** Client for /notification-campaigns, the unified notifications list. */
@Injectable({ providedIn: "root" })
export class CampaignService {
  private readonly baseUrl = `${environment.api}/notification-campaigns`;

  constructor(private http: HttpClient) {}

  /** GET / with only the filters that have a value. */
  list(query: CampaignListQuery = {}): Observable<Campaign[]> {
    let params = new HttpParams();
    for (const key of ["status", "reason", "source", "from", "to"] as const) {
      const value = query[key];
      if (value) params = params.set(key, value);
    }
    return this.http
      .get<MaybeEnvelope<{ items: Campaign[] }>>(this.baseUrl, { params })
      .pipe(map((response) => unwrapEnvelope(response)?.items ?? []));
  }

  get(id: string): Observable<CampaignDetail> {
    return this.http
      .get<MaybeEnvelope<CampaignDetail>>(`${this.baseUrl}/${id}`)
      .pipe(map((response) => unwrapEnvelope(response)));
  }

  /** Sends either `filters` or `clientIds`, never both. */
  create(request: CreateCampaignRequest): Observable<CreateCampaignResponse> {
    return this.http.post<MaybeEnvelope<CreateCampaignResponse>>(this.baseUrl, request).pipe(
      map((response) => {
        const body = unwrapEnvelope(response);
        return { campaign: body.campaign, skipped: body.skipped ?? [] };
      }),
    );
  }

  /** Idempotent; clients without a valid phone come back in `skipped`. */
  addRecipients(id: string, clientIds: string[]): Observable<AddRecipientsResponse> {
    return this.http
      .post<MaybeEnvelope<AddRecipientsResponse>>(`${this.baseUrl}/${id}/recipients`, {
        clientIds,
      })
      .pipe(
        map((response) => {
          const body = unwrapEnvelope(response);
          return { ...body, skipped: body.skipped ?? [] };
        }),
      );
  }

  removeRecipient(id: string, rid: string): Observable<RecipientMutationResult> {
    return this.recipientAction(id, rid, "remove");
  }

  restoreRecipient(id: string, rid: string): Observable<RecipientMutationResult> {
    return this.recipientAction(id, rid, "restore");
  }

  /** Idempotent on the backend: an already sent recipient comes back unchanged. */
  markSent(id: string, rid: string): Observable<RecipientMutationResult> {
    return this.recipientAction(id, rid, "mark-sent");
  }

  /** Within 10 minutes of sentAt; after that the backend answers 409. */
  undoSent(id: string, rid: string): Observable<RecipientMutationResult> {
    return this.recipientAction(id, rid, "undo-sent");
  }

  close(id: string): Observable<CampaignMutationResult> {
    return this.campaignAction(id, "close");
  }

  reopen(id: string): Observable<CampaignMutationResult> {
    return this.campaignAction(id, "reopen");
  }

  private recipientAction(
    id: string,
    rid: string,
    action: "remove" | "restore" | "mark-sent" | "undo-sent",
  ): Observable<RecipientMutationResult> {
    return this.http
      .post<MaybeEnvelope<RecipientMutationResult>>(
        `${this.baseUrl}/${id}/recipients/${rid}/${action}`,
        {},
      )
      .pipe(map((response) => unwrapEnvelope(response)));
  }

  private campaignAction(
    id: string,
    action: "close" | "reopen",
  ): Observable<CampaignMutationResult> {
    return this.http
      .post<MaybeEnvelope<CampaignMutationResult>>(`${this.baseUrl}/${id}/${action}`, {})
      .pipe(map((response) => unwrapEnvelope(response)));
  }
}

/**
 * The contract does not pin what recipient and campaign mutations return, so the
 * state accepts a recipient, a full detail, or nothing and reconciles each case.
 */
export type RecipientMutationResult =
  | Partial<CampaignRecipientDetail>
  | CampaignDetail
  | { recipient: Partial<CampaignRecipientDetail> }
  | null;

export type CampaignMutationResult = Campaign | CampaignDetail | { campaign: Campaign } | null;
