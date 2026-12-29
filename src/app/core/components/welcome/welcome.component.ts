import { financeAccess } from "@core/guards/finance.guard";
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AsyncPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  BehaviorSubject,
  catchError,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { DashboardService, Summary } from './dashboard.service';

const labels = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];
const number = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('es-UY', {
  notation: 'compact',
  maximumFractionDigits: 2,
});

function monthRange(period: string) {
  const [year, month] = period.split('-').map(Number);
  return {
    start: period + '-01',
    end: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10),
  };
}

export function chartData(data: Summary, fullMonth = true) {
  const income = data.income ?? [];
  const current = fullMonth
    ? (income.at(-1)?.amount ?? 0)
    : income.reduce((sum, p) => sum + p.amount, 0);
  const previous = fullMonth ? income.at(-2) : undefined;
  const daily = income[0]?.period.length === 10;
  const peak = Math.max(1, ...income.map((item) => item.amount));
  const step = 10 ** Math.floor(Math.log10(peak / 4));
  const ceiling = Math.ceil(peak / 4 / step) * step * 4;
  const points = income.map(({ period, amount }, i) => ({
    label: daily
      ? period.slice(8) + '/' + period.slice(5, 7)
      : labels[Number(period.slice(5)) - 1] +
        (income.length > 12 ? ' ' + period.slice(2, 4) : ''),
    period,
    amount,
    x: income.length === 1 ? 50 : (i * 100) / (income.length - 1),
    y: 100 - (amount * 100) / ceiling,
  }));
  const attempts = data.allowed + data.denied;
  return {
    ...data,
    attempts,
    points,
    current,
    daily,
    fullMonth,
    previous: previous
      ? labels[Number(previous.period.slice(5)) - 1].toLowerCase()
      : '',
    change: previous?.amount
      ? Math.round((current / previous.amount - 1) * 1000) / 10
      : null,
    assignedPct: data.active
      ? Math.round((data.assigned * 100) / data.active)
      : 0,
    allowedPct: attempts ? Math.round((data.allowed * 100) / attempts) : 0,
    ticks: [4, 3, 2, 1, 0].map((n) => compact.format((ceiling * n) / 4)),
    line: points.map((p) => p.x + ',' + p.y).join(' '),
  };
}

@Component({
  selector: 'app-welcome',
  standalone: true,
  imports: [RouterLink, AsyncPipe, FormsModule],
  templateUrl: './welcome.component.html',
  styleUrl: './welcome.component.css',
})
export class WelcomeComponent {
  readonly canViewFinances = financeAccess();
  private service = inject(DashboardService);
  readonly format = number.format;
  readonly today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Montevideo',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
  period = this.today;
  start = monthRange(this.today).start;
  end = monthRange(this.today).end;
  from = this.start;
  to = this.end;
  error = '';
  get fullMonth() {
    return (
      this.start === this.period + '-01' &&
      this.end === monthRange(this.period).end
    );
  }
  months = 6;
  // La caché solo vive mientras esta instancia de Inicio está abierta.
  private readonly cache = new Map<
    string,
    {
      data: ReturnType<typeof chartData>;
      expires: number;
    }
  >();
  private pending = false;
  private readonly refresh = new BehaviorSubject<void>(undefined);
  readonly state = this.refresh.pipe(
    map(() => [this.start, this.end, this.months, this.canViewFinances()].join(':')),
    distinctUntilChanged(
      (previous, key) =>
        previous === key &&
        (this.pending || (this.cache.get(key)?.expires ?? 0) > Date.now()),
    ),
    switchMap((key) => {
      const now = Date.now();
      for (const [id, entry] of this.cache) {
        if (entry.expires <= now) this.cache.delete(id);
      }
      const cached = this.cache.get(key);
      if (cached) {
        this.pending = false;
        return of({ data: cached.data, error: false });
      }
      this.pending = true;
      const fullMonth = this.fullMonth;
      return this.service.load(this.start, this.end, this.months).pipe(
        map((summary) => {
          const data = chartData(summary, fullMonth);
          this.pending = false;
          if (this.cache.size >= 12)
            this.cache.delete(this.cache.keys().next().value!);
          this.cache.set(key, { data, expires: Date.now() + 30_000 });
          return { data, error: false };
        }),
        startWith({ data: null, error: false }),
        catchError(() => {
          this.pending = false;
          return of({ data: null, error: true });
        }),
      );
    }),
  );

  reload(period = this.period, months = this.months) {
    if (
      !/^\d{4}-(0[1-9]|1[012])$/.test(period) ||
      period < '2000-01' ||
      period > '9998-12'
    )
      return;
    this.months = months;
    const { start, end } = monthRange(period);
    this.apply(start, end);
  }

  showLabel(index: number, count: number, intervals: number) {
    if (count <= intervals + 1) return true;
    const step = (count - 1) / intervals;
    return Math.round(Math.round(index / step) * step) === index;
  }

  move(delta: number) {
    const [year, month] = this.period.split('-').map(Number);
    this.reload(
      new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 7),
    );
  }

  apply(start: string, end: string) {
    if (
      !start ||
      !end ||
      start > end ||
      start < '2000-01-01' ||
      end > '9998-12-31'
    ) {
      this.error =
        'Elegí dos fechas válidas. Desde debe ser anterior o igual a Hasta.';
      return;
    }
    this.error = '';
    this.from = this.start = start;
    this.to = this.end = end;
    this.period = end.slice(0, 7);
    this.refresh.next();
  }
}
