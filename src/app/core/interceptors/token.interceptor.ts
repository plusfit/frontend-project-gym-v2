import {
  HttpErrorResponse,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
} from "@angular/common/http";
import { inject } from "@angular/core";
import { isPanelToken } from "@core/utilities/jwt-role.helper";
import { AuthState } from "@features/auth/state/auth.state";
import { Store } from "@ngxs/store";
import { catchError, throwError } from "rxjs";

/**
 * Interceptor to attach the Authorization header strictly for valid panel tokens (Admin or Trainer).
 */
export const tokenInterceptor: HttpInterceptorFn = (
  request: HttpRequest<unknown>,
  next: HttpHandlerFn,
) => {
  const store = inject(Store);
  const token = store.selectSnapshot(AuthState.accessToken);

  const outgoingRequest =
    token && isPanelToken(token)
      ? request.clone({
          setHeaders: {
            Authorization: `Bearer ${token}`,
          },
        })
      : request;

  return next(outgoingRequest).pipe(
    catchError((error: HttpErrorResponse) => {
      return throwError(() => error);
    }),
  );
};
