import { HttpErrorResponse } from "@angular/common/http";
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

export class RefreshTokenRejectedError extends Error {
  readonly isRefreshRejected = true;

  constructor(message = "Token de actualización inválido") {
    super(message);
    this.name = "RefreshTokenRejectedError";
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

export function isRefreshTokenRejectedError(error: unknown): error is RefreshTokenRejectedError {
  return (
    error instanceof RefreshTokenRejectedError ||
    (typeof error === "object" &&
      error !== null &&
      "isRefreshRejected" in error &&
      (error as { isRefreshRejected?: unknown }).isRefreshRejected === true)
  );
}

/**
 * Returns true when a refresh failure is transient (network drop/status 0,
 * timeout, 408, 429, or 5xx) and the existing session should be kept for retry.
 * Definitive rejections (400/401/403, backend `{ success: false }`, or invalid/non-panel role)
 * return false.
 */
export function isTemporaryRefreshError(error: unknown): boolean {
  if (isAdminAccessDeniedError(error) || isRefreshTokenRejectedError(error)) {
    return false;
  }

  if (error instanceof HttpErrorResponse) {
    const status = error.status;
    if (status === 400 || status === 401 || status === 403) {
      return false;
    }
    return status === 0 || status === 408 || status === 429 || (status >= 500 && status < 600);
  }

  if (error instanceof Error && error.name === "TimeoutError") {
    return true;
  }

  return false;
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

export function getUserIdFromToken(token: string | null | undefined): string | null {
  const payload = decodeJwtPayload(token);
  const id = payload?.["_id"] ?? payload?.["id"] ?? payload?.["sub"];
  return typeof id === "string" && id.trim().length > 0 ? id : null;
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

/**
 * Admins can manage (disable/delete) any account; Trainers can only disable/delete
 * non-panel accounts (Clients/Users) and cannot disable or delete themselves,
 * other Trainers, or Admins.
 */
export function canManageAccountRole(actorRole: unknown, targetRole: unknown): boolean {
  if (isAdminRole(actorRole)) {
    return true;
  }
  if (isTrainerRole(actorRole)) {
    return !canAccessAdminPanel(targetRole);
  }
  return false;
}

/**
 * Admins can edit any account; Trainers can edit non-panel accounts (Clients/Users)
 * and their own Trainer profile, but cannot edit Admins or other Trainers.
 */
export function canEditAccount(
  actorRole: unknown,
  targetRole: unknown,
  actorId?: string | null,
  targetId?: string | null,
): boolean {
  if (isAdminRole(actorRole)) {
    return true;
  }
  if (isTrainerRole(actorRole)) {
    if (!canAccessAdminPanel(targetRole)) {
      return true;
    }
    return Boolean(
      isTrainerRole(targetRole) &&
        actorId &&
        targetId &&
        actorId.trim() === targetId.trim(),
    );
  }
  return false;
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
