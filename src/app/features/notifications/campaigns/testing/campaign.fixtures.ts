import { Campaign, CampaignRecipientDetail } from "../interface/campaign.interface";

/** Test data shaped exactly like the backend contract. */
export function campaignFixture(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: "c1",
    title: "Pagos de diciembre",
    reason: "overdue_payment",
    messageTemplate: "Hola {nombre}",
    source: "manual",
    filters: null,
    periodKey: null,
    status: "open",
    createdBy: { id: "u1", name: "Luis" },
    createdAt: "2026-12-20T10:00:00.000Z",
    counts: { total: 2, sent: 0, pending: 2, removed: 0 },
    ...overrides,
  };
}

export function recipientFixture(
  overrides: Partial<CampaignRecipientDetail> = {},
): CampaignRecipientDetail {
  return {
    id: "r1",
    campaignId: "c1",
    clientId: "cl1",
    name: "Ana",
    phone: "099123456",
    status: "pending",
    sentAt: null,
    sentBy: null,
    attempts: [],
    message: "Hola Ana",
    waLink: "https://wa.me/59899123456?text=Hola%20Ana",
    flags: { hasPaid: false, disabled: false, lastContact: null },
    ...overrides,
  };
}
