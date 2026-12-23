import { CampaignRecipient } from "../interface/campaign.interface";
import {
  RECENT_CONTACT_DAYS,
  activeTotal,
  canUndo,
  contactedLabel,
  countRecipients,
  daysSinceContact,
  findNextPending,
  isReachablePhone,
  isRecentContact,
  mergeRecipient,
  progressLabel,
  progressPercent,
  reasonLabel,
  skipReasonLabel,
  sortNewestFirst,
  sourceLabel,
  unreachableHint,
} from "./campaign.util";

describe("campaign utils", () => {
  const NOW = new Date("2026-12-21T12:00:00.000Z");
  const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
  const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
  const contact = (sentAt: string) => ({ sentAt, campaignTitle: "Cumpleaños", sentByName: "Luis" });

  it("labels every reason and source in Spanish", () => {
    expect(reasonLabel("overdue_payment")).toBe("Pago atrasado");
    expect(reasonLabel("special_event")).toBe("Evento especial");
    expect(reasonLabel("weekly_goal")).toBe("Meta semanal");
    expect(reasonLabel("unknown")).toBe("unknown");
    expect(sourceLabel("automatic")).toBe("Automática");
    expect(sourceLabel("manual")).toBe("Manual");
    expect(skipReasonLabel("no_phone")).toBe("Sin teléfono registrado");
    expect(skipReasonLabel("duplicate_phone")).toBe("Comparte el teléfono con otro cliente");
  });

  it("shows progress as 'X de Y enviados' leaving removed recipients out", () => {
    const counts = { total: 10, sent: 3, pending: 5, removed: 2 };
    expect(activeTotal(counts)).toBe(8);
    expect(progressLabel(counts)).toBe("3 de 8 enviados");
    expect(progressPercent(counts)).toBe(38);
    expect(progressLabel(null)).toBe("0 de 0 enviados");
    expect(progressPercent({ total: 0, sent: 0, pending: 0, removed: 0 })).toBe(0);
  });

  it("counts recipients by status", () => {
    expect(
      countRecipients([
        { status: "sent" },
        { status: "pending" },
        { status: "removed" },
        { status: "pending" },
      ]),
    ).toEqual({ total: 4, sent: 1, pending: 2, removed: 1 });
  });

  it("allows undo only within 10 minutes of a send", () => {
    expect(canUndo({ status: "sent", sentAt: minutesAgo(9) }, NOW)).toBeTrue();
    expect(canUndo({ status: "sent", sentAt: minutesAgo(10) }, NOW)).toBeFalse();
    expect(canUndo({ status: "pending", sentAt: null }, NOW)).toBeFalse();
    expect(canUndo({ status: "sent", sentAt: "not a date" }, NOW)).toBeFalse();
  });

  it("warns about contacts within RECENT_CONTACT_DAYS", () => {
    expect(RECENT_CONTACT_DAYS).toBe(7);
    expect(isRecentContact(contact(daysAgo(6.9)), NOW)).toBeTrue();
    expect(isRecentContact(contact(daysAgo(7)), NOW)).toBeFalse();
    expect(isRecentContact(null, NOW)).toBeFalse();
  });

  it("says how many days ago the client was contacted", () => {
    expect(daysSinceContact(contact(daysAgo(3.5)), NOW)).toBe(3);
    expect(contactedLabel(contact(minutesAgo(30)), NOW)).toBe("Contactado hoy");
    expect(contactedLabel(contact(daysAgo(1)), NOW)).toBe("Contactado hace 1 día");
    expect(contactedLabel(contact(daysAgo(12)), NOW)).toBe("Contactado hace 12 días");
    expect(contactedLabel(null, NOW)).toBeNull();
  });

  it("finds the next pending recipient, wrapping around and skipping sent and removed", () => {
    const list = [
      { id: "a", status: "sent" },
      { id: "b", status: "pending" },
      { id: "c", status: "removed" },
      { id: "d", status: "pending" },
    ] as Pick<CampaignRecipient, "id" | "status">[];
    expect(findNextPending(list, null)?.id).toBe("b");
    expect(findNextPending(list, "b")?.id).toBe("d");
    expect(findNextPending(list, "d")?.id).toBe("b");
    expect(findNextPending([{ id: "a", status: "sent" }] as typeof list, null)).toBeNull();
  });

  it("keeps message, waLink and flags when a mutation returns a bare recipient", () => {
    const current = {
      id: "r1",
      status: "pending",
      message: "Hola Ana",
      waLink: "https://wa.me/59899?text=Hola",
      flags: { hasPaid: false, disabled: false, lastContact: null },
    } as never;
    const merged = mergeRecipient(current, { id: "r1", status: "sent", sentAt: NOW.toISOString() });
    expect(merged.status).toBe("sent");
    expect(merged.message).toBe("Hola Ana");
    expect(merged.waLink).toBe("https://wa.me/59899?text=Hola");
    expect(merged.flags.hasPaid).toBeFalse();
  });

  it("accepts the phone formats the backend can convert to a Uruguayan number", () => {
    expect(isReachablePhone("099123456")).toBeTrue();
    expect(isReachablePhone("099 123 456")).toBeTrue();
    expect(isReachablePhone("+598 99 123 456")).toBeTrue();
    expect(isReachablePhone("99123456")).toBeTrue();
    expect(isReachablePhone("12345")).toBeFalse();
    expect(isReachablePhone("0991234567890")).toBeFalse();
    expect(isReachablePhone("")).toBeFalse();
    expect(isReachablePhone(null)).toBeFalse();
  });

  it("words the skipped-phone hint in singular and plural", () => {
    expect(unreachableHint(1)).toBe("1 no tiene un teléfono válido y se va a omitir.");
    expect(unreachableHint(2)).toBe("2 no tienen un teléfono válido y se van a omitir.");
  });

  it("sorts campaigns newest first", () => {
    const sorted = sortNewestFirst([
      { id: "old", createdAt: "2026-12-01T00:00:00Z" },
      { id: "new", createdAt: "2026-12-20T00:00:00Z" },
    ] as never);
    expect(sorted.map((item) => item.id)).toEqual(["new", "old"]);
  });
});
