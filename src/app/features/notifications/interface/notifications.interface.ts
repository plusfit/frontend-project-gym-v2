import { NotificationReason, NotificationStatus } from "../enums/notifications.enum";

/** Staff user who performed an action, as the backend stores it. */
export interface NotificationActor {
    id: string;
    name: string;
}

export type NotificationChannel = "whatsapp_manual" | "whatsapp_cloud";

export interface NotificationAttempt {
    at: string;
    by: NotificationActor;
    action: "sent" | "undone";
}

/** Most recent OTHER sent notification for the same client. */
export interface ClientLastContact {
    sentAt: string;
    reason: NotificationReason;
    sentByName: string;
}

export interface NotificationSummary {
    total: number;
    sent: number;
    pending: number;
}

export class NotificationData {
    _id!: string;
    clientId!: {
        _id: string;
        name: string;
        email: string;
    };
    name!: string;
    reason!: NotificationReason;
    phone!: string;
    status!: NotificationStatus;
    createdAt!: string;
    updatedAt!: string;
    sentAt?: string | null;
    sentBy?: NotificationActor | null;
    channel?: NotificationChannel;
    attempts?: NotificationAttempt[];
    clientLastContact?: ClientLastContact | null;
}

export interface NotificationApiResponse {
    success: boolean;
    data: NotificationData[];
    total: number;
    page: number;
    pageSize: number;
}
