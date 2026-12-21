import { NotificationReason, NotificationStatus } from "../enums/notifications.enum";

export interface FiltersNotification {
    name?: string;
    status?: NotificationStatus;
    reason?: NotificationReason;
}

export interface PageNotification {
    page: number;
    pageSize: number;
    searchQ?: string;
    status?: NotificationStatus | "";
    reason?: NotificationReason | "";
    /** Staff user id that sent the notification. */
    sentBy?: string;
    /** ISO date. Applies to sentAt for sent items and createdAt for pending ones. */
    from?: string;
    /** ISO date. Applies to sentAt for sent items and createdAt for pending ones. */
    to?: string;
}
