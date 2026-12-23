import { JwtHelperService } from "@auth0/angular-jwt";
import { EClientRole } from "@core/enums/client-role.enum";

export const ADMIN_ACCESS_DENIED_TITLE = "Acceso denegado";
export const ADMIN_ACCESS_DENIED_MESSAGE =
  "Acceso denegado. Solo los administradores pueden ingresar al panel.";

const jwtHelper = new JwtHelperService();

export class AdminAccessDeniedError extends Error {
  readonly isAdminAccessDenied = true;

  constructor(message: string = ADMIN_ACCESS_DENIED_MESSAGE) {
    super(message);
    this.name = "AdminAccessDeniedError";
  }
}

export function isAdminAccessDeniedError(error: unknown): error is AdminAccessDeniedError {
  return (
    error instanceof AdminAccessDeniedError ||
    (typeof error === "object" &&
      error !== null &&
      "isAdminAccessDenied" in error &&
      (error as { isAdminAccessDenied?: unknown }).isAdminAccessDenied === true)
  );
}

export function decodeJwtPayload(
  token: string | null | undefined,
): Record<string, unknown> | null {
  if (!token || typeof token !== "string") {
    return null;
  }

  try {
    const decoded = jwtHelper.decodeToken(token);
    if (!decoded || typeof decoded !== "object") {
      return null;
    }
    return decoded as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function getRoleFromToken(token: string | null | undefined): string | null {
  const payload = decodeJwtPayload(token);
  const role = payload?.["role"];
  return typeof role === "string" && role.trim().length > 0 ? role : null;
}

export function isAdminRole(role: unknown): boolean {
  return role === EClientRole.ADMIN;
}

export function isAdminToken(token: string | null | undefined): boolean {
  return isAdminRole(getRoleFromToken(token));
}

export function hasValidAdminAuthResponse(
  accessToken: string | null | undefined,
  responseRole?: unknown,
): boolean {
  if (!isAdminToken(accessToken)) {
    return false;
  }

  if (responseRole !== undefined && responseRole !== null && !isAdminRole(responseRole)) {
    return false;
  }

  return true;
}
