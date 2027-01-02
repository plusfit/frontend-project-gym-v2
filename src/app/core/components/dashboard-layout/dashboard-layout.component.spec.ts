import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideRouter } from '@angular/router';
import { Actions, Store } from '@ngxs/store';
import { of } from 'rxjs';
import { ThemeService } from '../../services/theme.service';
import { DashboardLayoutComponent } from './dashboard-layout.component';

describe('DashboardLayoutComponent', () => {
  let component: DashboardLayoutComponent;
  let fixture: ComponentFixture<DashboardLayoutComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardLayoutComponent],
      providers: [
        provideRouter([]),
        { provide: Actions, useValue: {} },
        { provide: Store, useValue: { select: () => of(undefined), selectSignal: () => () => undefined } },
        { provide: ThemeService, useValue: { isDarkMode: () => false } },
      ]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(DashboardLayoutComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('permite volver a Inicio y recupera el menú al ampliar la pantalla', () => {
    const width = spyOnProperty(window, 'innerWidth', 'get').and.returnValue(390);
    component.updateMenu();
    fixture.detectChanges();
    expect(component.isMenuOpen).toBeTrue();
    fixture.nativeElement.querySelector('nav button').click();
    fixture.detectChanges();
    expect(component.isMenuOpen).toBeFalse();
    const home = fixture.nativeElement.querySelector('app-navigation a.nav-item[href="/"]');
    expect(home.textContent).toContain('Inicio');
    home.addEventListener('click', (event: MouseEvent) => event.preventDefault());
    home.click();
    expect(component.isMenuOpen).toBeTrue();
    width.and.returnValue(1280);
    component.updateMenu();
    expect(component.isMenuOpen).toBeFalse();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
