import { ClientLastContact, NotificationData, NotificationSummary } from "../interface/notifications.interface";
import { FiltersNotification, PageNotification } from "../interface/filters.notifications.interface";
import { BulkStatusResponse } from "../interface/bulk-status.interface";

export class NotificationsStateModel {
    loading?: boolean;
    notifications?: NotificationData[];
    page?: PageNotification | null;
    filters?: FiltersNotification | null;
    selectedNotification?: NotificationData;
    total?: number;
    error?: any;
    currentPage?: number;
    pageSize?: number;
    pageCount?: number;
    bulkStatus?: BulkStatusResponse | null;
    bulkLoading?: boolean;
    bulkError?: string | null;
    summary?: NotificationSummary | null;
    /** Ids whose undo the backend refused (409), so the action is hidden even with clock skew. */
    undoExpiredIds?: string[];
    clientLastContact?: ClientLastContact | null;
    clientLastContactLoading?: boolean;
}
