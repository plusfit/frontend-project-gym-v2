import { HttpErrorResponse } from "@angular/common/http";
import { Injectable } from "@angular/core";

import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import { getFriendlyErrorMessage, pickProperties } from "@core/utilities/helpers";
import {
  ADMIN_ACCESS_DENIED_MESSAGE,
  ADMIN_ACCESS_DENIED_TITLE,
  AdminAccessDeniedError,
  RefreshTokenRejectedError,
  decodeJwtPayload,
  getRoleFromToken,
  getUserIdFromToken,
  hasValidPanelAuthResponse,
  isAdminAccessDeniedError,
  isAdminToken,
  isPanelToken,
  isTemporaryRefreshError,
  isTrainerToken,
} from "@core/utilities/jwt-role.helper";
import { Action, NgxsOnInit, Selector, State, StateContext } from "@ngxs/store";
import { Observable, catchError, exhaustMap, of, switchMap, tap, throwError } from "rxjs";
import { AuthResponse, FirebaseAuthResponse, Profile, UserPreferences } from "../interfaces/auth";
import { AuthService } from "../services/auth.service";
import {
  ForgotPassword,
  GetNewToken,
  GetUserPreferences,
  Login,
  Logout,
  Register,
  SetMockAuth,
} from "./auth.actions";
import { AuthStateModel } from "./auth.model";

@State<AuthStateModel>({
  name: "auth",
  defaults: {
    auth: null,
    loading: false,
    preferences: null,
  },
})
@Injectable({ providedIn: "root" })
export class AuthState implements NgxsOnInit {
  @Selector()
  static authLoading(state: AuthStateModel): boolean {
    return state.loading || false;
  }

  @Selector()
  static accessToken(state: AuthStateModel): string | undefined {
    return state.auth?.accessToken;
  }

  @Selector()
  static refreshToken(state: AuthStateModel): string | undefined {
    return state.auth?.refreshToken;
  }

  @Selector()
  static userRole(state: AuthStateModel): string | null {
    return getRoleFromToken(state.auth?.accessToken);
  }

  @Selector()
  static isAdmin(state: AuthStateModel): boolean {
    return isAdminToken(state.auth?.accessToken);
  }

  @Selector()
  static isTrainer(state: AuthStateModel): boolean {
    return isTrainerToken(state.auth?.accessToken);
  }

  @Selector()
  static canAccessPanel(state: AuthStateModel): boolean {
    return isPanelToken(state.auth?.accessToken);
  }

  @Selector()
  static isAuthenticated(state: AuthStateModel): boolean {
    return isPanelToken(state.auth?.accessToken);
  }

  @Selector()
  static userId(state: AuthStateModel): string | undefined {
    return state.preferences?.id ?? getUserIdFromToken(state.auth?.accessToken) ?? undefined;
  }

  @Selector()
  static userNeedsOnboarding(state: AuthStateModel): boolean | undefined {
    return state.preferences?.needOnboarding;
  }

  @Selector()
  static userData(state: AuthStateModel): Profile | undefined {
    if (!state.preferences) {
      return undefined;
    }
    return pickProperties(state.preferences, "firstName", "lastName", "email", "role.name");
  }

  constructor(
    private authService: AuthService,
    private utilsService: UtilsService,
    private snackbar: SnackBarService,
  ) {}

  ngxsOnInit(ctx: StateContext<AuthStateModel>): void {
    const state = ctx.getState();
    const hasStoredTokens = Boolean(state.auth?.accessToken || state.auth?.refreshToken);

    if (hasStoredTokens && !isPanelToken(state.auth?.accessToken)) {
      this.clearAuthSession(ctx);
      if (this.utilsService.isBrowser) {
        this.snackbar.showError(ADMIN_ACCESS_DENIED_TITLE, ADMIN_ACCESS_DENIED_MESSAGE);
      }
    }
  }

  @Action(Login, { cancelUncompleted: true })
  login(ctx: StateContext<AuthStateModel>, action: Login): Observable<AuthResponse> {
    ctx.patchState({ loading: true });
    return this.authService.loginFirebase(action.payload).pipe(
      exhaustMap((response: FirebaseAuthResponse) => {
        return this.authService
          .login(response._tokenResponse.idToken, action.payload.recaptchaToken)
          .pipe(
            switchMap((authResponse: any) => {
              const data = authResponse?.data ?? authResponse;
              const accessToken = data?.accessToken;
              const refreshToken = data?.refreshToken;
              const responseRole = data?.role ?? data?.user?.role;

              if (!hasValidPanelAuthResponse(accessToken, responseRole)) {
                this.clearAuthSession(ctx);
                return throwError(() => new AdminAccessDeniedError());
              }

              ctx.patchState({
                auth: {
                  accessToken,
                  refreshToken,
                },
              });

              return of({ accessToken, refreshToken });
            }),
          );
      }),
      tap(() => {
        ctx.patchState({ loading: false });
      }),
      catchError((err: unknown) => {
        if (isAdminAccessDeniedError(err)) {
          this.clearAuthSession(ctx);
          this.snackbar.showError(ADMIN_ACCESS_DENIED_TITLE, err.message);
          return throwError(() => err);
        }

        ctx.patchState({ loading: false });
        const errorMessage = getFriendlyErrorMessage(err, "Error al iniciar sesión");
        this.snackbar.showError("Login Erróneo", errorMessage);
        return throwError(() => err);
      }),
    );
  }

  @Action(GetUserPreferences, { cancelUncompleted: true })
  getUserPreferences(ctx: StateContext<AuthStateModel>): Observable<UserPreferences> {
    ctx.patchState({ preferences: null });
    const accessToken = ctx.getState().auth?.accessToken;
    if (!accessToken || !isPanelToken(accessToken)) {
      return throwError(() => new Error("No hay token de acceso"));
    }
    return this.authService.getUserPreferences().pipe(
      tap((preferences: UserPreferences) => {
        ctx.patchState({ preferences });
      }),
      catchError((err: HttpErrorResponse) => {
        return throwError(() => err);
      }),
    );
  }

  @Action(Logout)
  logout(ctx: StateContext<AuthStateModel>): void {
    this.clearAuthSession(ctx);
  }

  @Action(Register, { cancelUncompleted: true })
  register(ctx: StateContext<AuthStateModel>): Observable<never> {
    this.clearAuthSession(ctx);
    this.snackbar.showError(ADMIN_ACCESS_DENIED_TITLE, ADMIN_ACCESS_DENIED_MESSAGE);
    return throwError(() => new AdminAccessDeniedError());
  }

  @Action(ForgotPassword, { cancelUncompleted: true })
  forgotPassword(
    ctx: StateContext<AuthStateModel>,
    action: ForgotPassword,
  ): Observable<AuthResponse> {
    ctx.patchState({ loading: true });
    const email = action.email;
    return this.authService.forgotPassword(email).pipe(
      tap(() => {
        ctx.patchState({ loading: false });
      }),
      catchError((err: HttpErrorResponse) => {
        ctx.patchState({ loading: false });
        //TODO: convertir los mensajes
        this.snackbar.showError("Falló en recuperar contraseña", err.message);
        return throwError(() => err);
      }),
    );
  }

  @Action(GetNewToken, { cancelUncompleted: true })
  getNewToken(ctx: StateContext<AuthStateModel>, action: GetNewToken): Observable<AuthResponse> {
    const refreshTokenPayload = action.payload;
    const rawRefreshToken = refreshTokenPayload?.refreshToken;

    if (!rawRefreshToken) {
      this.clearAuthSession(ctx);
      this.snackbar.showError("Sesión Expirada", "Por favor inicie sesión nuevamente");
      return throwError(() => new RefreshTokenRejectedError("Refresh token faltante"));
    }

    const decodedRefreshToken = decodeJwtPayload(rawRefreshToken);
    if (decodedRefreshToken && !isPanelToken(rawRefreshToken)) {
      this.clearAuthSession(ctx);
      this.snackbar.showError(ADMIN_ACCESS_DENIED_TITLE, ADMIN_ACCESS_DENIED_MESSAGE);
      return throwError(() => new AdminAccessDeniedError());
    }

    return this.authService.getNewToken(refreshTokenPayload).pipe(
      switchMap((authResponse: any) => {
        const data = authResponse?.data ?? authResponse;
        const accessToken = data?.accessToken;
        const refreshToken = data?.refreshToken;
        const responseRole = data?.role ?? data?.user?.role;

        if (data?.success === false || !accessToken) {
          return throwError(
            () => new RefreshTokenRejectedError(data?.error || "Token de actualización inválido"),
          );
        }

        if (!hasValidPanelAuthResponse(accessToken, responseRole)) {
          return throwError(() => new AdminAccessDeniedError());
        }

        ctx.patchState({
          auth: {
            accessToken,
            refreshToken,
          },
        });

        return of({ accessToken, refreshToken });
      }),
      catchError((err: unknown) => {
        if (isTemporaryRefreshError(err)) {
          return throwError(() => err);
        }

        this.clearAuthSession(ctx);

        if (isAdminAccessDeniedError(err)) {
          this.snackbar.showError(ADMIN_ACCESS_DENIED_TITLE, err.message);
        } else {
          this.snackbar.showError("Sesión Expirada", "Por favor inicie sesión nuevamente");
        }

        return throwError(() => err);
      }),
    );
  }

  @Action(SetMockAuth)
  setMockAuth(ctx: StateContext<AuthStateModel>, action: SetMockAuth): void {
    if (!isPanelToken(action.payload?.accessToken)) {
      this.clearAuthSession(ctx);
      return;
    }

    ctx.patchState({
      auth: {
        accessToken: action.payload.accessToken,
        refreshToken: action.payload.refreshToken || "",
      },
    });
  }

  private clearAuthSession(ctx: StateContext<AuthStateModel>): void {
    ctx.setState({
      auth: null,
      loading: false,
      preferences: null,
    });
    this.utilsService.cleanStorage();
    void this.authService.logoutFirebase();
  }
}
