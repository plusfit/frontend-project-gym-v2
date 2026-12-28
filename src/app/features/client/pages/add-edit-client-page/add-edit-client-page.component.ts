import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { SnackBarService } from '@core/services/snackbar.service';
import {
  SECTION_ACCESS_DENIED_MESSAGE,
  SECTION_ACCESS_DENIED_TITLE,
  canEditAccount,
} from '@core/utilities/jwt-role.helper';
import { AuthState } from '@features/auth/state/auth.state';
import { GetClientById } from '@features/client/state/clients.actions';
import { Actions, ofActionSuccessful, Store } from '@ngxs/store';
import { Subject, take, takeUntil } from 'rxjs';
import { ClientFormComponent } from '../../components/client-form/client-form.component';
import { MatTabsModule } from '@angular/material/tabs';
import { PlanFormComponent } from '../../../plans/components/plan-form/plan-form.component';
import { RoutineFormComponent } from '../../../routines/components/routine-form/routine-form.component';
import { AsyncPipe } from '@angular/common';

@Component({
  selector: 'app-add-edit-client-page',
  standalone: true,
  imports: [
    ClientFormComponent,
    MatTabsModule,
    PlanFormComponent,
    RoutineFormComponent,
    AsyncPipe,
  ],
  templateUrl: './add-edit-client-page.component.html',
  styleUrl: './add-edit-client-page.component.css',
})
export class AddEditClientPageComponent implements OnInit, OnDestroy {
  id: string = '';
  title = 'Editar cliente';
  isEdit = false;
  canEditTarget = true;
  plan$ = this.store.select((state) => state.plans.selectedPlan);

  private destroy = new Subject<void>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private snackbar: SnackBarService,
    private store: Store,
    private actions: Actions,
  ) {}

  ngOnInit(): void {
    this.id = this.route.snapshot.paramMap.get('id') ?? '';

    if (this.id && this.id !== 'crear') {
      this.canEditTarget = false;
      this.store.dispatch(new GetClientById(this.id));
      this.actions
        .pipe(ofActionSuccessful(GetClientById), takeUntil(this.destroy))
        .subscribe(() => {
          this.store
            .select((state) => state.clients.selectedClient)
            .pipe(take(1), takeUntil(this.destroy))
            .subscribe((selectedClient) => {
              const actorRole = this.store.selectSnapshot(AuthState.userRole);
              const actorId = this.store.selectSnapshot(AuthState.userId);
              const targetId = selectedClient?._id || this.id;

              if (!canEditAccount(actorRole, selectedClient?.role, actorId, targetId)) {
                this.canEditTarget = false;
                this.isEdit = false;
                this.snackbar.showError(
                  SECTION_ACCESS_DENIED_TITLE,
                  SECTION_ACCESS_DENIED_MESSAGE,
                );
                this.router.navigate(['/clientes']);
                return;
              }

              this.canEditTarget = true;
              this.isEdit = true;
            });
        });
    }
  }

  ngOnDestroy(): void {
    this.destroy.next();
    this.destroy.complete();
  }
}
