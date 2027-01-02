import {
  Campaign,
  CampaignCounts,
  CampaignLastContact,
  CampaignReason,
  CampaignRecipient,
  CampaignRecipientDetail,
  CampaignSkipReason,
  CampaignSource,
  CampaignStatus,
} from "../interface/campaign.interface";

/** Mirrors the backend constant: a contact newer than this many days warns of a duplicate. */
export const RECENT_CONTACT_DAYS = 7;

/** The backend accepts undo-sent only within this window after sentAt. */
export const UNDO_WINDOW_MINUTES = 10;

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export const CAMPAIGN_REASON_LABELS: Record<CampaignReason, string> = {
  overdue_payment: "Pago atrasado",
  special_event: "Evento especial",
  inactivity: "Inactividad",
  birthday: "Cumpleaños",
  first_time: "Primera vez",
  weekly_goal: "Meta semanal",
  other: "Otro",
};

export const CAMPAIGN_SOURCE_LABELS: Record<CampaignSource, string> = {
  manual: "Manual",
  automatic: "Automática",
};

export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatus, string> = {
  open: "Abierta",
  closed: "Cerrada",
};

export const SKIP_REASON_LABELS: Record<CampaignSkipReason, string> = {
  not_found: "Ya no existe en la base",
  no_phone: "Sin teléfono registrado",
  invalid_phone: "Teléfono con formato inválido",
  duplicate_phone: "Comparte el teléfono con otro cliente",
};

export const CAMPAIGN_REASONS = Object.keys(CAMPAIGN_REASON_LABELS) as CampaignReason[];

/** Overdue payments are finance data: that reason needs access to finances. */
export function visibleReasons(canViewFinances: boolean): CampaignReason[] {
  return CAMPAIGN_REASONS.filter((reason) => canViewFinances || reason !== "overdue_payment");
}

export function reasonLabel(reason: string): string {
  return CAMPAIGN_REASON_LABELS[reason as CampaignReason] ?? reason;
}

export function sourceLabel(source: string): string {
  return CAMPAIGN_SOURCE_LABELS[source as CampaignSource] ?? source;
}

export function statusLabel(status: string): string {
  return CAMPAIGN_STATUS_LABELS[status as CampaignStatus] ?? status;
}

export function skipReasonLabel(reason: string): string {
  return SKIP_REASON_LABELS[reason as CampaignSkipReason] ?? "No se pudo agregar";
}

const URUGUAY_COUNTRY_CODE = "598";
const NATIONAL_NUMBER_LENGTH = 8;

/**
 * Mirrors the backend's toUruguayE164: true when the stored phone can become a
 * valid Uruguayan WhatsApp number. Clients failing it are skipped as
 * no_phone or invalid_phone, so the admin warns about them beforehand.
 */
export function isReachablePhone(raw: string | null | undefined): boolean {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return false;
  const withoutCountryCode =
    digits.startsWith(URUGUAY_COUNTRY_CODE) && digits.length > NATIONAL_NUMBER_LENGTH
      ? digits.slice(URUGUAY_COUNTRY_CODE.length)
      : digits;
  return withoutCountryCode.replace(/^0+/, "").length === NATIONAL_NUMBER_LENGTH;
}

/** "1 no tiene un teléfono válido y se va a omitir." / "N no tienen …". */
export function unreachableHint(count: number): string {
  return count === 1
    ? "1 no tiene un teléfono válido y se va a omitir."
    : `${count} no tienen un teléfono válido y se van a omitir.`;
}

/** Recipients that still count: removed ones are out of the progress. */
export function activeTotal(counts: CampaignCounts | null | undefined): number {
  if (!counts) return 0;
  return (counts.sent ?? 0) + (counts.pending ?? 0);
}

/** "X de Y enviados", the progress line shown in the list and the detail. */
export function progressLabel(counts: CampaignCounts | null | undefined): string {
  return `${counts?.sent ?? 0} de ${activeTotal(counts)} enviados`;
}

export function progressPercent(counts: CampaignCounts | null | undefined): number {
  const total = activeTotal(counts);
  if (total === 0) return 0;
  return Math.round(((counts?.sent ?? 0) / total) * 100);
}

/** Recomputes counts from the loaded recipients so the header follows every action. */
export function countRecipients(recipients: Pick<CampaignRecipient, "status">[]): CampaignCounts {
  const counts: CampaignCounts = { total: recipients.length, sent: 0, pending: 0, removed: 0 };
  for (const recipient of recipients) {
    if (recipient.status === "sent") counts.sent++;
    else if (recipient.status === "removed") counts.removed++;
    else counts.pending++;
  }
  return counts;
}

/** Whole days since the client's last other contact, or null when there is none. */
export function daysSinceContact(
  lastContact: CampaignLastContact | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!lastContact?.sentAt) return null;
  const sentAt = new Date(lastContact.sentAt).getTime();
  if (Number.isNaN(sentAt)) return null;
  return Math.max(0, Math.floor((now.getTime() - sentAt) / DAY_MS));
}

/** True when the last other contact happened within RECENT_CONTACT_DAYS of now. */
export function isRecentContact(
  lastContact: CampaignLastContact | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!lastContact?.sentAt) return false;
  const sentAt = new Date(lastContact.sentAt).getTime();
  if (Number.isNaN(sentAt)) return false;
  return now.getTime() - sentAt < RECENT_CONTACT_DAYS * DAY_MS;
}

/** "Contactado hoy" / "Contactado hace 1 día" / "Contactado hace N días". */
export function contactedLabel(
  lastContact: CampaignLastContact | null | undefined,
  now: Date = new Date(),
): string | null {
  const days = daysSinceContact(lastContact, now);
  if (days === null) return null;
  if (days === 0) return "Contactado hoy";
  return `Contactado hace ${days} ${days === 1 ? "día" : "días"}`;
}

/** True while a sent recipient can still be undone (UNDO_WINDOW_MINUTES after sentAt). */
export function canUndo(
  recipient: Pick<CampaignRecipient, "status" | "sentAt">,
  now: Date = new Date(),
): boolean {
  if (recipient.status !== "sent" || !recipient.sentAt) return false;
  const sentAt = new Date(recipient.sentAt).getTime();
  if (Number.isNaN(sentAt)) return false;
  return now.getTime() - sentAt < UNDO_WINDOW_MINUTES * MINUTE_MS;
}

/**
 * Next pending recipient after `currentId` in display order, wrapping around.
 * Without a current one it returns the first pending; null when nothing is pending.
 */
export function findNextPending<T extends Pick<CampaignRecipient, "id" | "status">>(
  ordered: T[],
  currentId: string | null,
): T | null {
  const start = currentId ? ordered.findIndex((item) => item.id === currentId) : -1;
  for (let offset = 1; offset <= ordered.length; offset++) {
    const candidate = ordered[(start + offset + ordered.length) % ordered.length];
    if (candidate && candidate.status === "pending" && candidate.id !== currentId) {
      return candidate;
    }
  }
  return null;
}

/**
 * Merges a recipient returned by a mutation into the loaded one. Endpoints may
 * answer with the bare recipient, without message/waLink/flags, so the
 * detail-only fields are kept from what was already loaded.
 */
export function mergeRecipient(
  current: CampaignRecipientDetail,
  update: Partial<CampaignRecipientDetail>,
): CampaignRecipientDetail {
  return {
    ...current,
    ...update,
    message: update.message ?? current.message,
    waLink: update.waLink ?? current.waLink,
    flags: update.flags ?? current.flags,
  };
}

/** Local calendar day as YYYY-MM-DD, the value an <input type="date"> uses. */
export function toDateInputValue(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** ISO bounds of a local YYYY-MM-DD day. */
export function dayStartIso(day: string): string {
  return new Date(`${day}T00:00:00`).toISOString();
}

export function dayEndIso(day: string): string {
  return new Date(`${day}T23:59:59.999`).toISOString();
}

/** Newest first, the order the list endpoint promises; enforced again client side. */
export function sortNewestFirst(items: Campaign[]): Campaign[] {
  return [...items].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

/** "Notificación creada con 6 clientes"; every chosen client may have been skipped. */
export function createdNotice(total: number): string {
  if (total === 0) return "Notificación creada sin clientes";
  return `Notificación creada con ${total} ${total === 1 ? "cliente" : "clientes"}`;
}
