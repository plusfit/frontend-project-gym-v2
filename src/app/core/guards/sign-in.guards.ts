import { inject } from "@angular/core";
import { CanActivateFn, Router } from "@angular/router";
import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import {
  ADMIN_ACCESS_DENIED_MESSAGE,
  ADMIN_ACCESS_DENIED_TITLE,
} from "@core/utilities/jwt-role.helper";
import { Logout } from "@features/auth/state/auth.actions";
import { AuthState } from "@features/auth/state/auth.state";
import { Store } from "@ngxs/store";

/**
 * Guard that verifies the user is authenticated AND has strictly the Admin role
 * before allowing access to protected admin dashboard routes.
 */
export const signInGuard: CanActivateFn = () => {
  const router = inject(Router);
  const store = inject(Store);
  const utils = inject(UtilsService);
  const snackBar = inject(SnackBarService);

  const isAdmin = store.selectSnapshot(AuthState.isAdmin);
  if (isAdmin) {
    return true;
  }

  const rawAccessToken = store.selectSnapshot(AuthState.accessToken);
  const rawRefreshToken = store.selectSnapshot(AuthState.refreshToken);
  const hasNonAdminSession = Boolean(rawAccessToken || rawRefreshToken);

  if (hasNonAdminSession) {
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
