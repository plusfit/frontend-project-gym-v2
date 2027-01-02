import { HttpErrorResponse, HttpEvent, HttpHandlerFn, HttpRequest } from "@angular/common/http";
import { inject } from "@angular/core";
import { ErrorMessages, SnackBarHeaders } from "@core/enums/messages.enum";
import { SnackBarService } from "@core/services/snackbar.service";
import { getFriendlyErrorMessage } from "@core/utilities/helpers";
import {
  SECTION_ACCESS_DENIED_MESSAGE,
  SECTION_ACCESS_DENIED_TITLE,
  isAdminAccessDeniedError,
} from "@core/utilities/jwt-role.helper";
import { AuthState } from "@features/auth/state/auth.state";
import { Store } from "@ngxs/store";
import { Observable, catchError, throwError } from "rxjs";
import { SECONDARY_REQUEST } from "./secondary-request";

export function errorInterceptor(
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
): Observable<HttpEvent<unknown>> {
  const snackBar = inject(SnackBarService);
  const store = inject(Store);

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      if (isAdminAccessDeniedError(err)) {
        return throwError(() => err);
      }

      if (err.status === 403 && req.context.get(SECONDARY_REQUEST)) {
        return throwError(() => err);
      }

      if (err.status === 403 && store.selectSnapshot(AuthState.isTrainer)) {
        snackBar.showError(SECTION_ACCESS_DENIED_TITLE, SECTION_ACCESS_DENIED_MESSAGE);
        return throwError(() => err);
      }

      let message = "";
      if (err.error instanceof ProgressEvent) {
        // Client Side
        switch (err.status) {
          case 0:
            message = ErrorMessages.ConnectionError;
            break;
          case 503:
            message = ErrorMessages.ServiceUnavailable;
            break;
          default:
            message = err.statusText;
            break;
        }
      } else {
        // Server Side - Usar la función helper para obtener el mensaje más específico
        message = getFriendlyErrorMessage(err);
      }

      if (message === "Failed to fetch") {
        message = "Por favor recargue la página";
      }
      snackBar.showError(SnackBarHeaders.Error, message);
      return throwError(() => err);
    }),
  );
}
