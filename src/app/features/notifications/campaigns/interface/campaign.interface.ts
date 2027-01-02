/**
 * Notification campaigns: one list of "notifications" with a reason, a default
 * message with {nombre} and a fixed recipient list snapshotted at creation.
 * Staff sends each recipient 1-to-1 through wa.me; the backend records who and when.
 * Shapes mirror the shared backend contract exactly.
 */

export type CampaignReason =
  | "overdue_payment"
  | "special_event"
  | "inactivity"
  | "birthday"
  | "first_time"
  | "weekly_goal"
  | "other";

export type CampaignSource = "manual" | "automatic";

export type CampaignStatus = "open" | "closed";

export type CampaignRecipientStatus = "pending" | "sent" | "removed";

export type CampaignAttemptAction = "added" | "sent" | "undone" | "removed" | "restored";

export interface CampaignActor {
  id: string;
  name: string;
}

/** Same shape as the bulk-send filters. */
export interface CampaignFilters {
  searchQ: string;
  withoutPlan: boolean;
  disabled: boolean;
  /** Finance data: the API leaves it out for a Trainer. */
  overdue?: boolean;
}

export interface CampaignCounts {
  total: number;
  sent: number;
  pending: number;
  removed: number;
}

export interface Campaign {
  id: string;
  title: string;
  reason: CampaignReason;
  messageTemplate: string;
  source: CampaignSource;
  filters?: CampaignFilters | null;
  periodKey?: string | null;
  status: CampaignStatus;
  createdBy: CampaignActor | null;
  createdAt: string;
  counts: CampaignCounts;
}

export interface CampaignAttempt {
  at: string;
  by: CampaignActor;
  action: CampaignAttemptAction;
}

export interface CampaignLastContact {
  sentAt: string;
  campaignTitle: string;
  sentByName: string;
}

export interface CampaignRecipientFlags {
  /** Finance data: the API leaves it out for a Trainer. */
  hasPaid?: boolean;
  disabled: boolean;
  lastContact: CampaignLastContact | null;
}

export interface CampaignRecipient {
  id: string;
  campaignId: string;
  clientId: string;
  name: string;
  phone: string;
  status: CampaignRecipientStatus;
  sentAt: string | null;
  sentBy: CampaignActor | null;
  attempts: CampaignAttempt[];
}

/** A recipient as GET /:id returns it: interpolated message, wa.me link and flags. */
export interface CampaignRecipientDetail extends CampaignRecipient {
  message: string;
  waLink: string;
  flags: CampaignRecipientFlags;
}

export interface CampaignDetail {
  campaign: Campaign;
  recipients: CampaignRecipientDetail[];
}

export type CampaignSkipReason = "not_found" | "no_phone" | "invalid_phone" | "duplicate_phone";

export interface CampaignSkipped {
  clientId: string;
  name?: string | null;
  reason: CampaignSkipReason;
}

export interface CreateCampaignRequest {
  title: string;
  reason: CampaignReason;
  messageTemplate: string;
  filters?: CampaignFilters;
  clientIds?: string[];
}

export interface CreateCampaignResponse {
  campaign: Campaign;
  skipped: CampaignSkipped[];
}

/** POST /:id/recipients: the updated detail plus the clients that could not be added. */
export interface AddRecipientsResponse extends CampaignDetail {
  skipped: CampaignSkipped[];
}

export interface CampaignListQuery {
  status?: CampaignStatus | "";
  reason?: CampaignReason | "";
  source?: CampaignSource | "";
  from?: string;
  to?: string;
}
