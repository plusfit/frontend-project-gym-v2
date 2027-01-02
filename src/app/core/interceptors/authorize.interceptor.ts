import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
} from "@angular/common/http";
import { NgZone, inject } from "@angular/core";
import { Router } from "@angular/router";
import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import {
  ADMIN_ACCESS_DENIED_MESSAGE,
  ADMIN_ACCESS_DENIED_TITLE,
  AdminAccessDeniedError,
  decodeJwtPayload,
  isPanelToken,
  isTemporaryRefreshError,
  isTrainerToken,
} from "@core/utilities/jwt-role.helper";
import { GetNewToken, Logout } from "@features/auth/state/auth.actions";
import { AuthState } from "@features/auth/state/auth.state";
import { Store } from "@ngxs/store";
import { Observable, catchError, throwError } from "rxjs";
import { SECONDARY_REQUEST } from "./secondary-request";

const AUTH_ENDPOINTS = ["/auth/login", "/auth/refreshToken", "/auth/register", "/auth/google"];

const ROLE_FORBIDDEN_MESSAGES = [
  "rol de usuario no encontrado",
  "el usuario no tiene el rol requerido",
];

const isAuthEndpoint = (url: string): boolean => {
  return AUTH_ENDPOINTS.some((endpoint) => url.includes(endpoint));
};

const isRoleForbiddenResponse = (err: HttpErrorResponse): boolean => {
  const rawMessage =
    err?.error?.message ?? err?.error?.data?.message ?? err?.error?.error ?? "";
  if (typeof rawMessage !== "string") {
    return false;
  }
  const normalized = rawMessage.toLowerCase();
  return ROLE_FORBIDDEN_MESSAGES.some((msg) => normalized.includes(msg));
};

const forceLogoutAndRedirect = (store: Store, zone: NgZone, router: Router): void => {
  store.dispatch(new Logout());
  zone.run(() => router.navigate(["/auth/login"]));
};

const handleUnauthorizedError = (
  err: HttpErrorResponse,
  isAccessTokenExpired: boolean,
  isRefreshTokenExpired: boolean,
  store: Store,
  zone: NgZone,
  router: Router,
): void => {
  const currentAccessToken = store.selectSnapshot(AuthState.accessToken);
  const currentRefreshToken = store.selectSnapshot(AuthState.refreshToken);

  if (err.status === 403) {
    // Never attempt token refresh on 403 Forbidden (prevents infinite loops).
    if (!isPanelToken(currentAccessToken)) {
      forceLogoutAndRedirect(store, zone, router);
      return;
    }

    // Valid Trainer hitting an Admin-only endpoint: redirect cleanly without destroying session.
    if (isTrainerToken(currentAccessToken)) {
      if (isRoleForbiddenResponse(err)) {
        zone.run(() => router.navigate(["/"]));
      }
      return;
    }

    if (isRoleForbiddenResponse(err)) {
      forceLogoutAndRedirect(store, zone, router);
    }
    return;
  }

  if (err.status === 401 || err.status === 0) {
    const decodedRefresh = decodeJwtPayload(currentRefreshToken);
    const hasPanelRefreshToken = Boolean(
      currentRefreshToken && (!decodedRefresh || isPanelToken(currentRefreshToken)),
    );

    if (
      isPanelToken(currentAccessToken) &&
      hasPanelRefreshToken &&
      isAccessTokenExpired &&
      !isRefreshTokenExpired
    ) {
      store
        .dispatch(
          new GetNewToken({
            refreshToken: currentRefreshToken,
          }),
        )
        .subscribe({
          error: (refreshErr: unknown) => {
            if (!isTemporaryRefreshError(refreshErr)) {
              zone.run(() => router.navigate(["/auth/login"]));
            }
          },
        });
    } else if (err.status === 401) {
      forceLogoutAndRedirect(store, zone, router);
    }
  }
};

export const authorizeInterceptor: HttpInterceptorFn = (
  request: HttpRequest<unknown>,
  next: HttpHandlerFn,
): Observable<HttpEvent<unknown>> => {
  const router = inject(Router);
  const zone = inject(NgZone);
  const store = inject(Store);
  const utilsService = inject(UtilsService);
  const snackBar = inject(SnackBarService);

  if (isAuthEndpoint(request.url)) {
    return next(request);
  }

  const accessToken = store.selectSnapshot(AuthState.accessToken);
  const refreshToken = store.selectSnapshot(AuthState.refreshToken);

  if (!accessToken && !refreshToken) {
    return next(request);
  }

  if (!isPanelToken(accessToken)) {
    forceLogoutAndRedirect(store, zone, router);
    if (utilsService.isBrowser) {
      snackBar.showError(ADMIN_ACCESS_DENIED_TITLE, ADMIN_ACCESS_DENIED_MESSAGE);
    }
    return throwError(() => new AdminAccessDeniedError());
  }

  if (!refreshToken) {
    return next(request);
  }

  const isAccessTokenExpired = utilsService.isTokenExpired(accessToken as string);
  const isRefreshTokenExpired = utilsService.isTokenExpired(refreshToken);

  return next(request).pipe(
    catchError((err: HttpErrorResponse) => {
      const isSecondaryForbidden = err.status === 403 && request.context.get(SECONDARY_REQUEST);
      if (err instanceof HttpErrorResponse && !isSecondaryForbidden) {
        handleUnauthorizedError(
          err,
          isAccessTokenExpired,
          isRefreshTokenExpired,
          store,
          zone,
          router,
        );
      }
      return throwError(() => err);
    }),
  );
};
