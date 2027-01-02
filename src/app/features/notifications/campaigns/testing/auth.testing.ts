import { TestBed } from "@angular/core/testing";
import { EClientRole } from "@core/enums/client-role.enum";
import { UtilsService } from "@core/services/utils.service";
import { AuthService } from "@features/auth/services/auth.service";
import { Store } from "@ngxs/store";

/** What AuthState needs besides SnackBarService, which each spec already provides. */
export const AUTH_TEST_PROVIDERS = [
  { provide: AuthService, useValue: {} },
  { provide: UtilsService, useValue: { isBrowser: true } },
];

/** Signs in with an unsigned token of that role. Call it before creating the component. */
export function signInAs(role: EClientRole): void {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const accessToken = `${encode({ alg: "HS256" })}.${encode({ _id: "u1", role, exp })}.sig`;
  const store = TestBed.inject(Store);
  store.reset({ ...store.snapshot(), auth: { auth: { accessToken }, loading: false } });
}
