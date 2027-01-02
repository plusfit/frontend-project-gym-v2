import { secondaryRequest } from "@core/interceptors/secondary-request";
import { HttpClient, HttpParams } from "@angular/common/http";
import { Injectable } from "@angular/core";
import { Observable } from "rxjs";
import { map } from "rxjs/operators";
import { environment } from "../../../../environments/environment";
import { NotificationStatus } from "../enums/notifications.enum";
import { PageNotification } from "../interface/filters.notifications.interface";
import { ClientLastContact, NotificationData } from "../interface/notifications.interface";
import { ApiEnvelope, BulkSendResponse, BulkStatusResponse, BulkUploadResponse, TestSendResponse } from "../interface/bulk-status.interface";
import { WhatsAppStatusApiResponse, WhatsAppStatusResponse } from "../interface/whatsapp-status.interface";

@Injectable({
    providedIn: "root",
})
export class NotificationService {
    constructor(private http: HttpClient) {}

    getNotifications(page: number, limit: number): Observable<any> {
        const url = `/notifications?page=${page}&limit=${limit}`;
        return this.http.get<any>(`${environment.api}${url}`);
    }

    getNotificationById(id: string): Observable<any> {
        return this.http.get<any>(`${environment.api}/notifications/${id}`);
    }

    /** Paginated list with the work-queue filters; empty values are not sent. */
    getNotificationsByFilters(filters: PageNotification): Observable<any> {
        let params = new HttpParams()
            .set("page", filters.page.toString())
            .set("limit", filters.pageSize.toString());

        const optional: Array<[string, string | undefined]> = [
            ["searchQ", filters.searchQ],
            ["status", filters.status],
            ["reason", filters.reason],
            ["sentBy", filters.sentBy],
            ["from", filters.from],
            ["to", filters.to],
        ];
        for (const [key, value] of optional) {
            if (value) params = params.set(key, value);
        }

        return this.http.get<any>(`${environment.api}/notifications`, {
            params,
        });
    }

    /** Records that staff sent the message. Idempotent on the backend. */
    markSent(id: string): Observable<NotificationData> {
        return this.http
            .post<NotificationData | ApiEnvelope<NotificationData>>(
                `${environment.api}/notifications/${id}/mark-sent`,
                {},
            )
            .pipe(map((response) => unwrapEnvelope(response)));
    }

    /** Reverts a send within the undo window; the backend answers 409 after it. */
    undoSent(id: string): Observable<NotificationData> {
        return this.http
            .post<NotificationData | ApiEnvelope<NotificationData>>(
                `${environment.api}/notifications/${id}/undo-sent`,
                {},
            )
            .pipe(map((response) => unwrapEnvelope(response)));
    }

    getClientLastContact(clientId: string): Observable<ClientLastContact | null> {
        return this.http
            .get<ClientLastContact | ApiEnvelope<ClientLastContact | null> | null>(
                `${environment.api}/clients/${clientId}/last-contact`,
                { context: secondaryRequest() },
            )
            .pipe(map((response) => unwrapEnvelope(response) ?? null));
    }

    updateNotificationStatus(id: string, status: NotificationStatus): Observable<any> {
        return this.http.patch<any>(`${environment.api}/notifications/${id}`, {
            status,
        });
    }

    deleteNotification(id: string): Observable<any> {
        return this.http.delete<any>(`${environment.api}/notifications/${id}`);
    }

    uploadBulkCSV(file: File): Observable<BulkUploadResponse> {
        const formData = new FormData();
        formData.append("file", file);
        return this.http
            .post<ApiEnvelope<BulkUploadResponse>>(
                `${environment.api}/notifications/bulk-upload`,
                formData,
            )
            .pipe(map((response) => response.data));
    }

    /**
     * File-less bulk send. Posts the ids the admin selected and lets the backend
     * resolve the phones, so nothing is written to a file or parsed back.
     */
    sendBulkMessage(clientIds: string[], message: string): Observable<BulkSendResponse> {
        return this.http
            .post<ApiEnvelope<BulkSendResponse>>(
                `${environment.api}/notifications/bulk-send`,
                { clientIds, message },
            )
            .pipe(map((response) => response.data));
    }

    /**
     * Sends the campaign body to one phone — the admin's — before the real
     * bulk, so a typo is caught on one handset instead of on the client list.
     */
    sendTestMessage(phone: string, message: string): Observable<TestSendResponse> {
        return this.http
            .post<ApiEnvelope<TestSendResponse>>(
                `${environment.api}/notifications/test-send`,
                { phone, message },
            )
            .pipe(map((response) => response.data));
    }

    getBulkStatus(batchId: string): Observable<BulkStatusResponse> {
        return this.http
            .get<ApiEnvelope<BulkStatusResponse>>(
                `${environment.api}/notifications/bulk-status/${batchId}`,
            )
            .pipe(map((response) => response.data));
    }

    getWhatsAppStatus(): Observable<WhatsAppStatusResponse> {
        return this.http.get<WhatsAppStatusApiResponse>(
            `${environment.api}/whatsapp/status`,
        ).pipe(map((response) => response.data));
    }

    logoutWhatsApp(): Observable<{ message: string }> {
        return this.http.post<{ message: string }>(
            `${environment.api}/whatsapp/logout`,
            {},
        );
    }
}

/**
 * The API wraps most payloads in { success, data }; accept both the wrapped and
 * the bare shape so the admin does not depend on which one an endpoint uses.
 */
function unwrapEnvelope<T>(response: T | ApiEnvelope<T> | null): T {
    if (response && typeof response === "object" && "success" in response && "data" in response) {
        return (response as ApiEnvelope<T>).data;
    }
    return response as T;
}
