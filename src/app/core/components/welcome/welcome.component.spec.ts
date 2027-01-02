import { Store } from '@ngxs/store';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { DashboardService, Summary } from './dashboard.service';
import { WelcomeComponent, chartData } from './welcome.component';

const sample: Summary = {
  active: 248,
  assigned: 216,
  overdue: 18,
  allowed: 1200,
  denied: 50,
  routines: [{ name: 'Fuerza inicial', count: 64 }],
  income: [
    { period: '2025-12', amount: 0 },
    { period: '2026-01', amount: 100 },
    { period: '2026-02', amount: 112 },
  ],
};

describe('Inicio', () => {
  it('calcula porcentajes y variación entre meses', () => {
    const data = chartData(sample);
    expect(data.assignedPct).toBe(87);
    expect(data.allowedPct).toBe(96);
    expect(data.attempts).toBe(1250);
    expect(data.change).toBe(12);
    expect(data.points.map((p) => p.label)).toEqual(['Dic', 'Ene', 'Feb']);
  });

  it('evita dividir por cero en meses vacíos', () => {
    const data = chartData({
      ...sample,
      active: 0,
      assigned: 0,
      allowed: 0,
      denied: 0,
      income: sample.income!.map((p) => ({ ...p, amount: 0 })),
    });
    expect(data.change).toBeNull();
    expect(data.allowedPct).toBe(0);
    expect(data.points.every((p) => p.y === 100)).toBeTrue();
  });

  it('mantiene las gráficas y los enlaces dentro del espacio disponible', () => {
    const income = Array.from({ length: 12 }, (_, i) => ({
      period: '2025-' + String(i + 1).padStart(2, '0'),
      amount: 372000,
    }));
    TestBed.configureTestingModule({
      imports: [WelcomeComponent],
      providers: [
        provideRouter([]),
        {provide: Store, useValue: {selectSignal: () => () => 'e30.eyJyb2xlIjoiQWRtaW4ifQ.sig'}},
        {
          provide: DashboardService,
          useValue: {
            load: () => of({ ...sample, income }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(WelcomeComponent);
    fixture.componentInstance.reload('2025-12', 12);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('a.loss')?.getAttribute('href')).toContain(
      'overdue=true',
    );
    expect(host.querySelector('section a')?.getAttribute('href')).toContain(
      'startDate=2025-12-01',
    );
    for (const width of [1440, 1024, 720, 310, 240]) {
      host.style.width = width + 'px';
      for (const el of [
        host,
        ...Array.from(host.querySelectorAll('article,section,header')),
      ]) {
        expect(el.scrollWidth)
          .withContext(width + ' ' + el.tagName)
          .toBeLessThanOrEqual(el.clientWidth + 1);
      }
      const boxes = Array.from(host.querySelectorAll('.month'))
        .map((el) => el.getBoundingClientRect())
        .filter((b) => b.width);
      expect(boxes.length).toBeGreaterThanOrEqual(3);
      expect(boxes.slice(1).every((b, i) => b.left >= boxes[i].right))
        .withContext('meses ' + width)
        .toBeTrue();
    }
  });

  it('permite reintentar y cambiar el período', () => {
    const load = jasmine.createSpy().and.returnValues(
      throwError(() => new Error()),
      of(sample),
    );
    TestBed.configureTestingModule({
      imports: [WelcomeComponent],
      providers: [
        provideRouter([]),
        {provide: Store, useValue: {selectSignal: () => () => 'e30.eyJyb2xlIjoiQWRtaW4ifQ.sig'}},
        { provide: DashboardService, useValue: { load } },
      ],
    });
    const fixture = TestBed.createComponent(WelcomeComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    fixture.componentInstance.reload('2020-03', 3);
    fixture.detectChanges();
    expect(load).toHaveBeenCalledWith('2020-03-01', '2020-03-31', 3);
    expect(fixture.nativeElement.textContent).toContain('Fuerza inicial');
  });
});

describe('Filtros y permisos del resumen', () => {
  it('oculta datos financieros y permite filtrar por día y navegar entre meses', () => {
    const load = jasmine.createSpy().and.returnValue(of(sample));
    TestBed.configureTestingModule({
      imports: [WelcomeComponent],
      providers: [
        provideRouter([]),
        {provide: Store, useValue: {selectSignal: () => () => 'e30.eyJyb2xlIjoiVHJhaW5lciJ9.sig'}},
        { provide: DashboardService, useValue: { load } },
      ],
    });
    const fixture = TestBed.createComponent(WelcomeComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.plot')).toBeNull();
    expect(element.querySelectorAll('article').length).toBe(3);
    expect(element.textContent).not.toContain('Ingresos');
    expect(element.textContent).toContain('Clientes con atraso');
    expect(element.querySelector('a.loss')?.getAttribute('href')).toBe(
      '/clientes?overdue=true',
    );
    component.apply('2025-12-31', '2025-12-31');
    expect(load).toHaveBeenCalledWith('2025-12-31', '2025-12-31', 6);
    component.move(1);
    expect(component.start).toBe('2026-01-01');
    expect(component.end).toBe('2026-01-31');
    component.move(-1);
    expect(component.end).toBe('2025-12-31');
    component.apply('2026-02-21', '2026-01-01');
    expect(component.error).toBeTruthy();
    expect(component.end).toBe('2025-12-31');
  });
  it('centra un día y suma los ingresos de la semana', () => {
    const income = [{ period: '2025-12-31', amount: 45 }];
    expect(chartData({ ...sample, income }, false).points[0].x).toBe(50);
    expect(
      chartData(
        {
          ...sample,
          income: [...income, { period: '2026-01-01', amount: 35 }],
        },
        false,
      ).current,
    ).toBe(80);
  });
});

describe('Caché de Inicio', () => {
  function setup() {
    const load = jasmine.createSpy().and.returnValue(of(sample));
    TestBed.configureTestingModule({
      imports: [WelcomeComponent],
      providers: [
        provideRouter([]),
        {provide: Store, useValue: {selectSignal: () => () => 'e30.eyJyb2xlIjoiQWRtaW4ifQ.sig'}},
        { provide: DashboardService, useValue: { load } },
      ],
    });
    const component =
      TestBed.createComponent(WelcomeComponent).componentInstance;
    return { component, load };
  }

  it('reutiliza el resultado sin mostrar carga y vence a los 30 segundos', () => {
    const { component, load } = setup();
    const now = spyOn(Date, 'now').and.returnValue(1000);
    const views: unknown[] = [];
    const subscription = component.state.subscribe((v) => views.push(v));
    component.reload();
    expect(load).toHaveBeenCalledTimes(1);
    component.move(-1);
    const count = views.length;
    component.move(1);
    expect(views.length).toBe(count + 1);
    expect(views.at(-1)).toEqual(views[1]);
    expect(load).toHaveBeenCalledTimes(2);
    now.and.returnValue(31000);
    component.reload();
    expect(load).toHaveBeenCalledTimes(3);
    component.reload(component.period, 12);
    expect(load).toHaveBeenCalledTimes(4);
    subscription.unsubscribe();
  });

  it('evita duplicados en curso y permite reintentar el mismo rango si falla', () => {
    const { component, load } = setup();
    const request = new Subject<Summary>();
    load.and.returnValues(request, of(sample));
    const subscription = component.state.subscribe();
    component.reload();
    expect(load).toHaveBeenCalledTimes(1);
    request.error(new Error());
    component.reload();
    expect(load).toHaveBeenCalledTimes(2);
    subscription.unsubscribe();
  });
});
