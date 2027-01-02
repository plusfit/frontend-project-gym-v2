import { NotificationStatus } from "../enums/notifications.enum";
import { PageNotification } from "../interface/filters.notifications.interface";

export class GetNotifications {
    static readonly type = "[Notification] GetNotifications";
    constructor(public readonly payload: PageNotification) { }
}

export class GetNotificationById {
    static readonly type = "[Notification] GetNotificationById";
    constructor(public readonly id: string) { }
}

export class UpdateNotificationStatus {
    static readonly type = "[Notification] UpdateNotificationStatus";
    constructor(
        public readonly id: string,
        public readonly status: NotificationStatus,
    ) { }
}

export class DeleteNotification {
    static readonly type = "[Notification] DeleteNotification";
    constructor(public readonly id: string) { }
}

/** Staff sent the WhatsApp message from their phone: record who and when. */
export class MarkNotificationSent {
    static readonly type = "[Notification] MarkNotificationSent";
    constructor(public readonly id: string) { }
}

/** Revert a send within the backend's undo window. */
export class UndoNotificationSent {
    static readonly type = "[Notification] UndoNotificationSent";
    constructor(public readonly id: string) { }
}

export class GetClientLastContact {
    static readonly type = "[Notification] GetClientLastContact";
    constructor(public readonly clientId: string) { }
}
