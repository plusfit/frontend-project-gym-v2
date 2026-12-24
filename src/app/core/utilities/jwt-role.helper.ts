import { JwtHelperService } from "@auth0/angular-jwt";
import { CLIENT_ROLE_LABELS, EClientRole } from "@core/enums/client-role.enum";

export const ADMIN_ACCESS_DENIED_TITLE = "Acceso denegado";
export const ADMIN_ACCESS_DENIED_MESSAGE =
  "Acceso denegado. Solo administradores y entrenadores pueden ingresar al panel.";

export const SECTION_ACCESS_DENIED_TITLE = "Acceso restringido";
export const SECTION_ACCESS_DENIED_MESSAGE =
  "No tenés permisos para acceder a esta sección.";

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

export function isTrainerRole(role: unknown): boolean {
  return role === EClientRole.TRAINER;
}

export function canAccessAdminPanel(role: unknown): boolean {
  return isAdminRole(role) || isTrainerRole(role);
}

export function getRoleLabel(role: unknown): string {
  if (role === EClientRole.ADMIN) {
    return CLIENT_ROLE_LABELS[EClientRole.ADMIN];
  }
  if (role === EClientRole.TRAINER) {
    return CLIENT_ROLE_LABELS[EClientRole.TRAINER];
  }
  if (role === EClientRole.CLIENT) {
    return CLIENT_ROLE_LABELS[EClientRole.CLIENT];
  }
  return typeof role === "string" ? role : "";
}

export function isAdminToken(token: string | null | undefined): boolean {
  return isAdminRole(getRoleFromToken(token));
}

export function isTrainerToken(token: string | null | undefined): boolean {
  return isTrainerRole(getRoleFromToken(token));
}

export function isPanelToken(token: string | null | undefined): boolean {
  return canAccessAdminPanel(getRoleFromToken(token));
}

export function hasValidPanelAuthResponse(
  accessToken: string | null | undefined,
  responseRole?: unknown,
): boolean {
  if (!isPanelToken(accessToken)) {
    return false;
  }

  if (responseRole !== undefined && responseRole !== null && !canAccessAdminPanel(responseRole)) {
    return false;
  }

  return true;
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
