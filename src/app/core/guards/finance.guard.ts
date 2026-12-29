import { computed, inject } from "@angular/core";
import { CanActivateFn, Router } from "@angular/router";
import { JwtHelperService } from "@auth0/angular-jwt";
import { EClientRole } from "@core/enums/client-role.enum";
import { AuthState } from "@features/auth/state/auth.state";
import { Store } from "@ngxs/store";

// Control de presentación. La API verifica la firma y autoriza cada solicitud.
export function financeAccess() {
  const token = inject(Store).selectSignal(AuthState.accessToken);
  const jwt = new JwtHelperService();
  return computed(() => {
    const value = token();
    if (!value) return false;
    try {
      return jwt.decodeToken(value)?.role === EClientRole.ADMIN;
    } catch {
      return false;
    }
  });
}

export const financeGuard: CanActivateFn = () =>
  financeAccess()() || inject(Router).createUrlTree(["/"]);
