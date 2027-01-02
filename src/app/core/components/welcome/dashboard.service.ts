import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface Summary {
  active: number;
  assigned: number;
  overdue: number;
  allowed: number;
  denied: number;
  routines: { name: string; count: number }[];
  income?: { period: string; amount: number }[];
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private http = inject(HttpClient);

  load(startDate: string, endDate: string, months: number) {
    return this.http
      .get<{ data: Summary }>(environment.api + '/dashboard/summary', {
        params: { startDate, endDate, months },
      })
      .pipe(map((response) => response.data));
  }
}
