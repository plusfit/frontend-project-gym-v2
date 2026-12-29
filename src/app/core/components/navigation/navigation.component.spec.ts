import { signal } from '@angular/core';
import { Store } from '@ngxs/store';
import { provideRouter, UrlTree } from '@angular/router';
import { financeGuard } from '../../guards/finance.guard';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NavigationComponent } from './navigation.component';

describe('NavigationComponent', () => {
  const token = signal<string | undefined>(undefined);
  let component: NavigationComponent;
  let fixture: ComponentFixture<NavigationComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NavigationComponent],
      providers: [provideRouter([]), {provide: Store, useValue: {selectSignal: () => token}}]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(NavigationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('restringe Pagos en el menú y en la ruta al actualizar el rol', () => {
    const check = () => TestBed.runInInjectionContext(() => financeGuard({} as never, {} as never));
    token.set('e30.eyJyb2xlIjoiQWRtaW4ifQ.sig');
    fixture.detectChanges();
    expect(check()).toBeTrue();
    expect(fixture.nativeElement.querySelector('a[href="/pagos"]')).toBeTruthy();
    token.set('e30.eyJyb2xlIjoiVHJhaW5lciJ9.sig');
    fixture.detectChanges();
    expect(check() instanceof UrlTree).toBeTrue();
    expect(fixture.nativeElement.querySelector('a[href="/pagos"]')).toBeNull();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
