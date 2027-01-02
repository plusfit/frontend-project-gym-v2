import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { SnackBarService } from '@core/services/snackbar.service';
import { ScheduleState } from '@features/schedule/state/schedule.state';
import { Actions, Store } from '@ngxs/store';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { CalendarScheduleComponent } from './calendar-schedule.component';

describe('CalendarScheduleComponent', () => {
  let fixture: ComponentFixture<CalendarScheduleComponent>;
  let disabledDays: BehaviorSubject<string[]>;
  let closed: Subject<{ confirmed: boolean } | undefined>;
  let dispatch: jasmine.Spy;
  let toggle: HTMLButtonElement;
  let day: string;

  beforeEach(async () => {
    disabledDays = new BehaviorSubject<string[]>([]);
    closed = new Subject();
    dispatch = jasmine.createSpy('dispatch').and.returnValue(of(null));
    await TestBed.configureTestingModule({
      imports: [CalendarScheduleComponent, NoopAnimationsModule],
      providers: [
        { provide: Store, useValue: {
          select: (selector: unknown) => selector === ScheduleState.disabledDays ? disabledDays : of(false),
          selectSnapshot: () => disabledDays.value,
          dispatch,
        } },
        { provide: Actions, useValue: of() },
        { provide: SnackBarService, useValue: { showSuccess: jasmine.createSpy() } },
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => closed }) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CalendarScheduleComponent);
    fixture.componentRef.setInput('schedule', []);
    fixture.detectChanges();
    await fixture.whenStable();
    day = fixture.componentInstance.days[0];
    toggle = fixture.nativeElement.querySelector('mat-slide-toggle button');
  });

  it('keeps the day enabled while confirming and after cancellation', () => {
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    closed.next({ confirmed: false });
    fixture.detectChanges();
    expect(dispatch).not.toHaveBeenCalled();
    expect(toggle.getAttribute('aria-checked')).toBe('true');
  });

  it('keeps a disabled day disabled when the dialog is dismissed', () => {
    disabledDays.next([day]);
    fixture.detectChanges();
    toggle.click();
    closed.next(undefined);
    fixture.detectChanges();
    expect(dispatch).not.toHaveBeenCalled();
    expect(toggle.getAttribute('aria-checked')).toBe('false');
  });

  it('updates the switch only when the confirmed state arrives', () => {
    toggle.click();
    expect(dispatch).not.toHaveBeenCalled();
    closed.next({ confirmed: true });
    fixture.detectChanges();
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    disabledDays.next([day]);
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-checked')).toBe('false');
  });
});
