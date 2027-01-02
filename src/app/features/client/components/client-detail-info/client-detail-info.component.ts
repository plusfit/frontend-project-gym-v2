import { AsyncPipe, DatePipe, JsonPipe, NgClass } from "@angular/common";
import { Component, OnInit, OnDestroy } from "@angular/core";
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatIconModule } from "@angular/material/icon";
import { MatCardModule } from "@angular/material/card";
import { ClientsState } from "@features/client/state/clients.state";
import { GetUserPassword, ClearUserPassword, SendForgotPassword } from "@features/client/state/clients.actions";
import { Actions, Store, ofActionSuccessful } from "@ngxs/store";
import { Observable, Subject, distinctUntilChanged, filter, map, takeUntil } from "rxjs";
import { GetClientLastContact } from "@features/notifications/state/notifications.actions";
import { NotificationsState } from "@features/notifications/state/notifications.state";
import { ClientLastContact } from "@features/notifications/interface/notifications.interface";
import { getReasonLabel } from "@features/notifications/utils/work-queue.util";
import { environment } from "../../../../../environments/environment";
import { LoaderComponent } from "../../../../shared/components/loader/loader.component";
import { TranslationPipe } from "@shared/pipes/translation.pipe";
import { BadgeComponent } from "@shared/components/badge/badge.component";
import { EColorBadge } from "@shared/enums/badge-color.enum";
import {
  SECTION_ACCESS_DENIED_MESSAGE,
  SECTION_ACCESS_DENIED_TITLE,
} from "@core/utilities/jwt-role.helper";
import { ForgotPassword } from "@features/auth/state/auth.actions";
import { AuthState } from "@features/auth/state/auth.state";
import { SnackBarService } from "@core/services/snackbar.service";

@Component({
  selector: "app-client-detail-info",
  standalone: true,
  imports: [
    AsyncPipe, 
    LoaderComponent,
    DatePipe, 
    TranslationPipe, 
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    NgClass,
    MatIconModule,
    MatCardModule
  ],
  templateUrl: "./client-detail-info.component.html",
  styleUrl: "./client-detail-info.component.css",
})
export class ClientDetailInfoComponent implements OnInit, OnDestroy {
  clientInfo$: Observable<any> | undefined;
  userPassword$: Observable<string | null> | undefined;
  passwordLoading$: Observable<boolean> | undefined;
  passwordError$: Observable<any> | undefined;
  forgotPasswordLoading$: Observable<boolean> | undefined;
  forgotPasswordSuccess$: Observable<boolean> | undefined;
  forgotPasswordError$: Observable<any> | undefined;
  isAdmin$: Observable<boolean>;
  lastContact$: Observable<ClientLastContact | null> | undefined;
  lastContactLoading$: Observable<boolean> | undefined;
  adminCodeForm: FormGroup;
  showPasswordSection = false;
  passwordVisible = false;
  private destroy = new Subject<void>();

  constructor(
    private store: Store,
    private actions: Actions,
    private fb: FormBuilder,
    private snackBarService: SnackBarService,
  ) {
    this.isAdmin$ = this.store.select(AuthState.isAdmin);
    this.adminCodeForm = this.fb.group({
      adminCode: ['', [Validators.required, Validators.minLength(1)]]
    });
  }

  ngOnInit(): void {
    this.clientInfo$ = this.store.select(ClientsState.getSelectedClient);
    this.userPassword$ = this.store.select(ClientsState.getUserPassword);
    this.passwordLoading$ = this.store.select(ClientsState.isPasswordLoading);
    this.passwordError$ = this.store.select(ClientsState.getPasswordError);
    this.forgotPasswordLoading$ = this.store.select(ClientsState.isForgotPasswordLoading);
    this.forgotPasswordSuccess$ = this.store.select(ClientsState.getForgotPasswordSuccess);
    this.forgotPasswordError$ = this.store.select(ClientsState.getForgotPasswordError);
    this.lastContact$ = this.store.select(NotificationsState.getClientLastContact);
    this.lastContactLoading$ = this.store.select(NotificationsState.isClientLastContactLoading);

    // Load the last WhatsApp contact once per client shown in the profile.
    this.clientInfo$
      .pipe(
        map((client) => client?._id as string | undefined),
        filter((id): id is string => !!id),
        distinctUntilChanged(),
        takeUntil(this.destroy),
      )
      .subscribe((clientId) => this.store.dispatch(new GetClientLastContact(clientId)));
  }

  /**
   * Toggle the password section visibility (Admin only)
   */
  togglePasswordSection(): void {
    if (!this.store.selectSnapshot(AuthState.isAdmin)) {
      this.showPasswordSection = false;
      this.snackBarService.showError(SECTION_ACCESS_DENIED_TITLE, SECTION_ACCESS_DENIED_MESSAGE);
      return;
    }

    this.showPasswordSection = !this.showPasswordSection;
    if (!this.showPasswordSection) {
      this.clearPassword();
    }
  }

  /**
   * Request user password with admin code (Admin only)
   */
  requestPassword(): void {
    if (!this.store.selectSnapshot(AuthState.isAdmin)) {
      this.showPasswordSection = false;
      this.snackBarService.showError(SECTION_ACCESS_DENIED_TITLE, SECTION_ACCESS_DENIED_MESSAGE);
      return;
    }

    if (this.adminCodeForm.valid) {
      const adminCode = this.adminCodeForm.get('adminCode')?.value;
      const clientInfo = this.store.selectSnapshot(ClientsState.getSelectedClient);
      
      if (clientInfo?._id) {
        this.store.dispatch(new GetUserPassword(clientInfo._id, adminCode));
      }
    }
  }

  /**
   * Clear the password from state
   */
  clearPassword(): void {
    this.store.dispatch(ClearUserPassword);
    this.adminCodeForm.reset();
    this.passwordVisible = false;
  }

  /**
   * Toggle password visibility
   */
  togglePasswordVisibility(): void {
    this.passwordVisible = !this.passwordVisible;
  }

  /**
   * Check if the admin code matches the environment code
   */
  isValidAdminCode(): boolean {
    const adminCode = this.adminCodeForm.get('adminCode')?.value;
    return adminCode === environment.adminPasswordCode;
  }

  /**
   * Send forgot password email to user
   */
  sendForgotPasswordEmail(): void {
    const clientInfo = this.store.selectSnapshot(ClientsState.getSelectedClient);

    if (clientInfo?.identifier) {
      this.store.dispatch(new ForgotPassword(clientInfo.identifier));
      
      // Escuchar cuando la acción sea exitosa y mostrar toast
      this.actions
        .pipe(ofActionSuccessful(ForgotPassword), takeUntil(this.destroy))
        .subscribe(() => {
          this.snackBarService.showSuccess(
            "Éxito", 
            "Se ha enviado el email de recuperación de contraseña correctamente"
          );
        });
    }
  }

  /**
   * Get badge color based on total accesses count
   */
  getTotalAccessesBadgeColor(totalAccesses: number): EColorBadge {
    if (!totalAccesses || totalAccesses === 0) {
      return EColorBadge.NEUTRAL;
    }
    if (totalAccesses <= 5) {
      return EColorBadge.WARNING;
    }
    if (totalAccesses <= 15) {
      return EColorBadge.INFO;
    }
    return EColorBadge.SUCCESS;
  }

  /**
   * Get activity level description based on total accesses
   */
  getActivityLevel(totalAccesses: number): string {
    if (!totalAccesses || totalAccesses === 0) {
      return "Sin actividad";
    }
    if (totalAccesses <= 5) {
      return "Poco activo";
    }
    if (totalAccesses <= 15) {
      return "Moderado";
    }
    return "Muy activo";
  }

  ngOnDestroy(): void {
    this.destroy.next();
    this.destroy.complete();
  }

  reasonLabel(reason: string): string {
    return getReasonLabel(reason);
  }

  protected readonly Object = Object;
}
