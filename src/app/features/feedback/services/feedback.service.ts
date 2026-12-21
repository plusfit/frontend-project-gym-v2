import { Injectable } from "@angular/core";
import { HttpClient, HttpParams } from "@angular/common/http";
import { Observable } from "rxjs";

import { environment } from "../../../../environments/environment";
import {
  FeedbackFilters,
  FeedbackResponse,
  FeedbackStatus,
  FeedbackStatusUpdateResponse,
} from "../interfaces/feedback.interface";

@Injectable({
  providedIn: "root",
})
export class FeedbackService {
  private readonly baseUrl = `${environment.api}/feedback`;

  constructor(private http: HttpClient) { }

  /**
   * Obtener feedback de clientes con filtros y paginación
   */
  getFeedbacks(filters: FeedbackFilters): Observable<FeedbackResponse> {
    let params = new HttpParams()
      .set("page", filters.page.toString())
      .set("limit", filters.limit.toString());

    if (filters.status) {
      params = params.set("status", filters.status);
    }
    if (filters.category) {
      params = params.set("category", filters.category);
    }
    if (filters.rating) {
      params = params.set("rating", filters.rating.toString());
    }
    if (filters.search) {
      params = params.set("search", filters.search);
    }
    if (filters.dateFrom) {
      params = params.set("dateFrom", filters.dateFrom);
    }
    if (filters.dateTo) {
      params = params.set("dateTo", filters.dateTo);
    }

    return this.http.get<FeedbackResponse>(this.baseUrl, { params });
  }

  /**
   * Actualizar el estado de un feedback
   */
  updateStatus(
    id: string,
    status: FeedbackStatus
  ): Observable<FeedbackStatusUpdateResponse> {
    return this.http.patch<FeedbackStatusUpdateResponse>(
      `${this.baseUrl}/${id}/status`,
      { status }
    );
  }
}
