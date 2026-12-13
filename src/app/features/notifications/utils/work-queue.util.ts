import { NotificationReason, NotificationStatus } from "../enums/notifications.enum";
import { ClientLastContact, NotificationData } from "../interface/notifications.interface";

/** Mirrors the backend constant RECENT_CONTACT_DAYS: contacts newer than this warn of a duplicate. */
export const RECENT_CONTACT_DAYS = 7;

/** The backend accepts undo-sent only within this window after sentAt. */
export const UNDO_WINDOW_MINUTES = 10;

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

/** Display order of the queue groups. Unknown reasons go last, in arrival order. */
const REASON_ORDER: string[] = [
  NotificationReason.FIRST_TIME,
  NotificationReason.INACTIVITY,
  NotificationReason.BIRTHDAY,
  NotificationReason.WEEKLY_GOAL_COMPLETED,
];

export interface ReasonGroup {
  reason: NotificationReason;
  items: NotificationData[];
}

export function isSent(notification: Pick<NotificationData, "status">): boolean {
  return notification.status === NotificationStatus.COMPLETED;
}

/** True when the client's last other contact happened within RECENT_CONTACT_DAYS of `now`. */
export function isRecentContact(
  lastContact: ClientLastContact | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!lastContact?.sentAt) return false;
  const sentAt = new Date(lastContact.sentAt).getTime();
  if (Number.isNaN(sentAt)) return false;
  return now.getTime() - sentAt < RECENT_CONTACT_DAYS * DAY_MS;
}

/** True while a sent notification can still be undone (UNDO_WINDOW_MINUTES after sentAt). */
export function canUndo(notification: NotificationData, now: Date = new Date()): boolean {
  if (!isSent(notification) || !notification.sentAt) return false;
  const sentAt = new Date(notification.sentAt).getTime();
  if (Number.isNaN(sentAt)) return false;
  return now.getTime() - sentAt < UNDO_WINDOW_MINUTES * MINUTE_MS;
}

/** Groups by reason in a fixed order, keeping the incoming order inside each group. */
export function groupByReason(notifications: NotificationData[]): ReasonGroup[] {
  const groups = new Map<NotificationReason, NotificationData[]>();
  for (const notification of notifications) {
    const items = groups.get(notification.reason) ?? [];
    items.push(notification);
    groups.set(notification.reason, items);
  }

  const rank = (reason: string) => {
    const index = REASON_ORDER.indexOf(reason);
    return index === -1 ? REASON_ORDER.length : index;
  };

  return [...groups.entries()]
    .map(([reason, items]) => ({ reason, items }))
    .sort((a, b) => rank(a.reason) - rank(b.reason));
}

/** Items in the order the queue renders them. */
export function flattenGroups(groups: ReasonGroup[]): NotificationData[] {
  return groups.flatMap((group) => group.items);
}

/**
 * Next pending item after `currentId` in display order, wrapping around.
 * Without a current item it returns the first pending one; null when nothing is pending.
 */
export function findNextPending(
  ordered: NotificationData[],
  currentId: string | null,
): NotificationData | null {
  const start = currentId ? ordered.findIndex((item) => item._id === currentId) : -1;
  for (let offset = 1; offset <= ordered.length; offset++) {
    const candidate = ordered[(start + offset + ordered.length) % ordered.length];
    if (candidate && !isSent(candidate) && candidate._id !== currentId) return candidate;
  }
  return null;
}

/** Prepared message per reason, unchanged from the previous manual flow. */
export function buildWhatsAppMessage(
  notification: Pick<NotificationData, "name" | "reason">,
): string {
  const name = notification.name;
  switch (notification.reason) {
    case NotificationReason.BIRTHDAY:
      return `¡Feliz cumpleaños, ${name}!\n\nTodo el equipo de +FIT te desea un día increíble. ¡Esperamos verte pronto para celebrar juntos!\n\nEntra a nuestra app, que te dejamos un detalle especial...`;
    case NotificationReason.FIRST_TIME:
      return `¡Hola ${name}! ¿Cómo estás?\n\nTe escribimos desde +FIT para agradecerte por haber empezado con nosotros. Queríamos saber cómo te sentiste después de tu primera sesión y cómo viene esa recuperación muscular.\n\n¡Cualquier duda que tengas con los ejercicios, estamos para ayudarte! Nos vemos pronto.`;
    case NotificationReason.WEEKLY_GOAL_COMPLETED:
      return `¡Felicitaciones, ${name}! \n\nCompletaste tu semana de entrenamiento al 100%. Sabemos bien que requiere constancia y compromiso, y nos pone muy contentos ver tu evolución de cerca.\n\nGracias por confiar en nuestro equipo para acompañar tu proceso. ¡Nos vemos la semana que viene con la energía de siempre!`;
    default:
      return `Holaa ${name}, te contactamos desde el +FIT porque te extrañamos`;
  }
}

/** wa.me link with the prepared text, or null when the client has no phone. */
export function buildWhatsAppUrl(
  notification: Pick<NotificationData, "name" | "reason" | "phone">,
): string | null {
  const phoneNumber = (notification.phone ?? "").replace(/\D/g, "");
  if (!phoneNumber) return null;
  return `https://wa.me/598${phoneNumber}?text=${encodeURIComponent(buildWhatsAppMessage(notification))}`;
}

export function getReasonLabel(reason: NotificationReason | string): string {
  switch (reason) {
    case NotificationReason.FIRST_TIME:
      return "Primera vez";
    case NotificationReason.INACTIVITY:
      return "Inactividad";
    case NotificationReason.BIRTHDAY:
      return "Cumpleaños";
    case NotificationReason.WEEKLY_GOAL_COMPLETED:
      return "Meta semanal";
    default:
      return reason;
  }
}

/** Local calendar day as YYYY-MM-DD, the value an <input type="date"> uses. */
export function toDateInputValue(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Converts a YYYY-MM-DD day into the ISO bounds of that local day. */
export function dayStartIso(day: string): string {
  return new Date(`${day}T00:00:00`).toISOString();
}

export function dayEndIso(day: string): string {
  return new Date(`${day}T23:59:59.999`).toISOString();
}
