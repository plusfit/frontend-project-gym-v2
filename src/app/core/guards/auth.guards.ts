import { inject } from "@angular/core";
import { CanActivateFn, Router } from "@angular/router";
import { Logout } from "@features/auth/state/auth.actions";
import { AuthState } from "@features/auth/state/auth.state";
import { Store } from "@ngxs/store";

/**
 * Guard for auth routes (/auth/*): redirects already-authenticated Admin users
 * to the dashboard, and clears any stale non-Admin tokens so login stays accessible.
 */
export const authGuard: CanActivateFn = () => {
  const store = inject(Store);
  const router = inject(Router);

  const isAdmin = store.selectSnapshot(AuthState.isAdmin);
  if (isAdmin) {
    router.navigate(["/"]);
    return false;
  }

  const rawAccessToken = store.selectSnapshot(AuthState.accessToken);
  const rawRefreshToken = store.selectSnapshot(AuthState.refreshToken);
  if (rawAccessToken || rawRefreshToken) {
    store.dispatch(new Logout());
  }

  return true;
};
