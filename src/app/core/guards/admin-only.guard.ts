import { inject } from "@angular/core";
import { CanActivateFn, Router } from "@angular/router";
import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import {
  ADMIN_ACCESS_DENIED_MESSAGE,
  ADMIN_ACCESS_DENIED_TITLE,
  SECTION_ACCESS_DENIED_MESSAGE,
  SECTION_ACCESS_DENIED_TITLE,
} from "@core/utilities/jwt-role.helper";
import { Logout } from "@features/auth/state/auth.actions";
import { AuthState } from "@features/auth/state/auth.state";
import { Store } from "@ngxs/store";

/**
 * Guard that restricts Admin-only sections (Payments and Configuration).
 * Valid Trainers are redirected cleanly to the dashboard without logging them out.
 */
export const adminOnlyGuard: CanActivateFn = () => {
  const router = inject(Router);
  const store = inject(Store);
  const utils = inject(UtilsService);
  const snackBar = inject(SnackBarService);

  if (store.selectSnapshot(AuthState.isAdmin)) {
    return true;
  }

  if (store.selectSnapshot(AuthState.canAccessPanel)) {
    if (utils.isBrowser) {
      snackBar.showError(SECTION_ACCESS_DENIED_TITLE, SECTION_ACCESS_DENIED_MESSAGE);
    }
    router.navigate(["/"]);
    return false;
  }

  const rawAccessToken = store.selectSnapshot(AuthState.accessToken);
  const rawRefreshToken = store.selectSnapshot(AuthState.refreshToken);
  if (rawAccessToken || rawRefreshToken) {
    store.dispatch(new Logout());
    if (utils.isBrowser) {
      snackBar.showError(ADMIN_ACCESS_DENIED_TITLE, ADMIN_ACCESS_DENIED_MESSAGE);
    }
  }

  utils.isBrowser
    ? router.navigate(["/auth/login"])
    : router.navigate(["loading"]);
  return false;
};
