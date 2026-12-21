import { NotificationReason, NotificationStatus } from "../enums/notifications.enum";
import { NotificationData } from "../interface/notifications.interface";
import {
  RECENT_CONTACT_DAYS,
  UNDO_WINDOW_MINUTES,
  buildWhatsAppUrl,
  canUndo,
  findNextPending,
  flattenGroups,
  groupByReason,
  isRecentContact,
} from "./work-queue.util";

function item(overrides: Partial<NotificationData> = {}): NotificationData {
  return {
    _id: "n1",
    clientId: { _id: "c1", name: "Ana", email: "ana@test.com" },
    name: "Ana",
    reason: NotificationReason.INACTIVITY,
    phone: "099 123 456",
    status: NotificationStatus.PENDING,
    createdAt: "2026-12-13T10:00:00.000Z",
    updatedAt: "2026-12-13T10:00:00.000Z",
    ...overrides,
  } as NotificationData;
}

const NOW = new Date("2026-12-13T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;

describe("work queue utils", () => {
  describe("isRecentContact", () => {
    it("uses the backend's 7-day window", () => {
      expect(RECENT_CONTACT_DAYS).toBe(7);
    });

    it("warns when the last contact is inside the window", () => {
      const sentAt = new Date(NOW.getTime() - 6 * DAY).toISOString();
      expect(
        isRecentContact({ sentAt, reason: NotificationReason.BIRTHDAY, sentByName: "Ana" }, NOW),
      ).toBeTrue();
    });

    it("does not warn at or past 7 days", () => {
      const sentAt = new Date(NOW.getTime() - 7 * DAY).toISOString();
      expect(
        isRecentContact({ sentAt, reason: NotificationReason.BIRTHDAY, sentByName: "Ana" }, NOW),
      ).toBeFalse();
    });

    it("does not warn without a last contact", () => {
      expect(isRecentContact(null, NOW)).toBeFalse();
      expect(isRecentContact(undefined, NOW)).toBeFalse();
    });
  });

  describe("canUndo", () => {
    it("allows undo of a sent item within 10 minutes", () => {
      const sentAt = new Date(NOW.getTime() - (UNDO_WINDOW_MINUTES - 1) * MINUTE).toISOString();
      expect(canUndo(item({ status: NotificationStatus.COMPLETED, sentAt }), NOW)).toBeTrue();
    });

    it("refuses after 10 minutes", () => {
      const sentAt = new Date(NOW.getTime() - UNDO_WINDOW_MINUTES * MINUTE).toISOString();
      expect(canUndo(item({ status: NotificationStatus.COMPLETED, sentAt }), NOW)).toBeFalse();
    });

    it("refuses pending items and sent items without sentAt", () => {
      expect(canUndo(item(), NOW)).toBeFalse();
      expect(
        canUndo(item({ status: NotificationStatus.COMPLETED, sentAt: null }), NOW),
      ).toBeFalse();
    });
  });

  describe("groupByReason", () => {
    it("groups in a fixed reason order and keeps item order inside a group", () => {
      const groups = groupByReason([
        item({ _id: "a", reason: NotificationReason.BIRTHDAY }),
        item({ _id: "b", reason: NotificationReason.FIRST_TIME }),
        item({ _id: "c", reason: NotificationReason.BIRTHDAY }),
      ]);

      expect(groups.map((g) => g.reason)).toEqual([
        NotificationReason.FIRST_TIME,
        NotificationReason.BIRTHDAY,
      ]);
      expect(groups[1].items.map((i) => i._id)).toEqual(["a", "c"]);
    });

    it("returns no groups for an empty list", () => {
      expect(groupByReason([])).toEqual([]);
    });
  });

  describe("findNextPending", () => {
    const ordered = flattenGroups(
      groupByReason([
        item({ _id: "a", reason: NotificationReason.FIRST_TIME }),
        item({
          _id: "b",
          reason: NotificationReason.FIRST_TIME,
          status: NotificationStatus.COMPLETED,
        }),
        item({ _id: "c", reason: NotificationReason.INACTIVITY }),
      ]),
    );

    it("starts at the first pending item", () => {
      expect(findNextPending(ordered, null)?._id).toBe("a");
    });

    it("skips sent items", () => {
      expect(findNextPending(ordered, "a")?._id).toBe("c");
    });

    it("wraps around to the start", () => {
      expect(findNextPending(ordered, "c")?._id).toBe("a");
    });

    it("returns null when nothing else is pending", () => {
      const allSent = [item({ _id: "x", status: NotificationStatus.COMPLETED })];
      expect(findNextPending(allSent, null)).toBeNull();
      expect(findNextPending([item({ _id: "only" })], "only")).toBeNull();
    });
  });

  describe("buildWhatsAppUrl", () => {
    it("builds the wa.me link with the Uruguay prefix and the prepared text", () => {
      const url = buildWhatsAppUrl(item({ reason: NotificationReason.INACTIVITY }));
      expect(url).toBe(
        `https://wa.me/598099123456?text=${encodeURIComponent("Holaa Ana, te contactamos desde el +FIT porque te extrañamos")}`,
      );
    });

    it("returns null without a phone", () => {
      expect(buildWhatsAppUrl(item({ phone: "" }))).toBeNull();
    });
  });
});
