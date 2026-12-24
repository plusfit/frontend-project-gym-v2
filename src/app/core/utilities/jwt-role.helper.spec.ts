import { HttpErrorResponse } from "@angular/common/http";
import { EClientRole } from "@core/enums/client-role.enum";
import { TimeoutError } from "rxjs";
import {
  ADMIN_ACCESS_DENIED_MESSAGE,
  AdminAccessDeniedError,
  RefreshTokenRejectedError,
  canAccessAdminPanel,
  canEditAccount,
  canManageAccountRole,
  decodeJwtPayload,
  getRoleFromToken,
  getRoleLabel,
  getUserIdFromToken,
  hasValidAdminAuthResponse,
  hasValidPanelAuthResponse,
  isAdminAccessDeniedError,
  isAdminRole,
  isAdminToken,
  isPanelToken,
  isTemporaryRefreshError,
  isTrainerRole,
  isTrainerToken,
} from "./jwt-role.helper";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.test-signature`;
}

describe("jwt-role.helper", () => {
  it("recognizes exact Admin and Trainer roles and panel access", () => {
    const adminToken = createTestJwt({ _id: "1", email: "admin@gym.com", role: EClientRole.ADMIN });
    const trainerToken = createTestJwt({
      _id: "2",
      email: "trainer@gym.com",
      role: EClientRole.TRAINER,
    });

    expect(getRoleFromToken(adminToken)).toBe("Admin");
    expect(isAdminToken(adminToken)).toBeTrue();
    expect(isTrainerToken(adminToken)).toBeFalse();
    expect(isPanelToken(adminToken)).toBeTrue();
    expect(hasValidAdminAuthResponse(adminToken)).toBeTrue();
    expect(hasValidPanelAuthResponse(adminToken)).toBeTrue();

    expect(getRoleFromToken(trainerToken)).toBe("Trainer");
    expect(isAdminToken(trainerToken)).toBeFalse();
    expect(isTrainerToken(trainerToken)).toBeTrue();
    expect(isPanelToken(trainerToken)).toBeTrue();
    expect(hasValidAdminAuthResponse(trainerToken)).toBeFalse();
    expect(hasValidPanelAuthResponse(trainerToken)).toBeTrue();
  });

  it("maps canonical role values to Spanish UI labels", () => {
    expect(getRoleLabel(EClientRole.ADMIN)).toBe("Administrador");
    expect(getRoleLabel(EClientRole.TRAINER)).toBe("Entrenador");
    expect(getRoleLabel(EClientRole.CLIENT)).toBe("Cliente");
    expect(getRoleLabel(null)).toBe("");
  });

  it("rejects User role, case mismatches, unknown roles, and missing roles", () => {
    const userToken = createTestJwt({ _id: "2", email: "user@gym.com", role: EClientRole.CLIENT });
    const lowercaseAdminToken = createTestJwt({ _id: "3", role: "admin" });
    const lowercaseTrainerToken = createTestJwt({ _id: "4", role: "trainer" });
    const unknownRoleToken = createTestJwt({ _id: "5", role: "Client" });
    const missingRoleToken = createTestJwt({ _id: "6", email: "norole@gym.com" });
    const emptyRoleToken = createTestJwt({ _id: "7", role: "" });

    for (const token of [
      userToken,
      lowercaseAdminToken,
      lowercaseTrainerToken,
      unknownRoleToken,
      missingRoleToken,
      emptyRoleToken,
    ]) {
      expect(isAdminToken(token)).toBeFalse();
      expect(isTrainerToken(token)).toBeFalse();
      expect(isPanelToken(token)).toBeFalse();
    }
  });

  it("handles null, undefined, empty, and malformed tokens safely without throwing", () => {
    expect(decodeJwtPayload(null)).toBeNull();
    expect(decodeJwtPayload(undefined)).toBeNull();
    expect(decodeJwtPayload("")).toBeNull();
    expect(decodeJwtPayload("not-a-jwt")).toBeNull();
    expect(decodeJwtPayload("a.invalid-base64!.c")).toBeNull();

    expect(isPanelToken(null)).toBeFalse();
    expect(isPanelToken(undefined)).toBeFalse();
    expect(isPanelToken("not-a-jwt")).toBeFalse();
  });

  it("validates role helpers and rejects contradictory response roles", () => {
    const trainerToken = createTestJwt({ role: EClientRole.TRAINER });

    expect(isAdminRole("Admin")).toBeTrue();
    expect(isAdminRole("Trainer")).toBeFalse();
    expect(isTrainerRole("Trainer")).toBeTrue();
    expect(isTrainerRole("Admin")).toBeFalse();
    expect(canAccessAdminPanel("Admin")).toBeTrue();
    expect(canAccessAdminPanel("Trainer")).toBeTrue();
    expect(canAccessAdminPanel("User")).toBeFalse();

    expect(hasValidPanelAuthResponse(trainerToken, EClientRole.TRAINER)).toBeTrue();
    expect(hasValidPanelAuthResponse(trainerToken, EClientRole.CLIENT)).toBeFalse();
  });

  it("identifies AdminAccessDeniedError instances", () => {
    const err = new AdminAccessDeniedError();
    expect(err.message).toBe(ADMIN_ACCESS_DENIED_MESSAGE);
    expect(isAdminAccessDeniedError(err)).toBeTrue();
    expect(isAdminAccessDeniedError(new Error("other"))).toBeFalse();
  });

  it("distinguishes temporary refresh failures from definitive rejections", () => {
    expect(isTemporaryRefreshError(new HttpErrorResponse({ status: 0 }))).toBeTrue();
    expect(isTemporaryRefreshError(new HttpErrorResponse({ status: 408 }))).toBeTrue();
    expect(isTemporaryRefreshError(new HttpErrorResponse({ status: 429 }))).toBeTrue();
    expect(isTemporaryRefreshError(new HttpErrorResponse({ status: 500 }))).toBeTrue();
    expect(isTemporaryRefreshError(new HttpErrorResponse({ status: 503 }))).toBeTrue();
    expect(isTemporaryRefreshError(new TimeoutError())).toBeTrue();

    expect(isTemporaryRefreshError(new HttpErrorResponse({ status: 400 }))).toBeFalse();
    expect(isTemporaryRefreshError(new HttpErrorResponse({ status: 401 }))).toBeFalse();
    expect(isTemporaryRefreshError(new HttpErrorResponse({ status: 403 }))).toBeFalse();
    expect(isTemporaryRefreshError(new RefreshTokenRejectedError())).toBeFalse();
    expect(isTemporaryRefreshError(new AdminAccessDeniedError())).toBeFalse();
  });

  it("enforces account management permissions by actor and target role", () => {
    expect(canManageAccountRole(EClientRole.ADMIN, EClientRole.ADMIN)).toBeTrue();
    expect(canManageAccountRole(EClientRole.ADMIN, EClientRole.TRAINER)).toBeTrue();
    expect(canManageAccountRole(EClientRole.ADMIN, EClientRole.CLIENT)).toBeTrue();

    expect(canManageAccountRole(EClientRole.TRAINER, EClientRole.CLIENT)).toBeTrue();
    expect(canManageAccountRole(EClientRole.TRAINER, undefined)).toBeTrue();
    expect(canManageAccountRole(EClientRole.TRAINER, EClientRole.TRAINER)).toBeFalse();
    expect(canManageAccountRole(EClientRole.TRAINER, EClientRole.ADMIN)).toBeFalse();

    expect(canManageAccountRole(EClientRole.CLIENT, EClientRole.CLIENT)).toBeFalse();
  });

  it("extracts user id from JWT payload and allows Trainers to edit only their own profile or Users", () => {
    const trainerToken = createTestJwt({ _id: "trainer-1", role: EClientRole.TRAINER });
    const subToken = createTestJwt({ sub: "sub-1", role: EClientRole.ADMIN });

    expect(getUserIdFromToken(trainerToken)).toBe("trainer-1");
    expect(getUserIdFromToken(subToken)).toBe("sub-1");
    expect(getUserIdFromToken("bad-token")).toBeNull();
    expect(getUserIdFromToken(null)).toBeNull();

    // Trainer: can edit own account and User, cannot edit another Trainer or Admin
    expect(canEditAccount(EClientRole.TRAINER, EClientRole.TRAINER, "trainer-1", "trainer-1")).toBeTrue();
    expect(canEditAccount(EClientRole.TRAINER, EClientRole.CLIENT, "trainer-1", "user-1")).toBeTrue();
    expect(canEditAccount(EClientRole.TRAINER, EClientRole.TRAINER, "trainer-1", "trainer-2")).toBeFalse();
    expect(canEditAccount(EClientRole.TRAINER, EClientRole.TRAINER, "trainer-1", undefined)).toBeFalse();
    expect(canEditAccount(EClientRole.TRAINER, EClientRole.ADMIN, "trainer-1", "admin-1")).toBeFalse();
    expect(canEditAccount(EClientRole.TRAINER, EClientRole.ADMIN, "trainer-1", "trainer-1")).toBeFalse();

    // Admin: can edit any account
    expect(canEditAccount(EClientRole.ADMIN, EClientRole.ADMIN, "admin-1", "admin-2")).toBeTrue();
    expect(canEditAccount(EClientRole.ADMIN, EClientRole.TRAINER, "admin-1", "trainer-1")).toBeTrue();
    expect(canEditAccount(EClientRole.ADMIN, EClientRole.CLIENT, "admin-1", "user-1")).toBeTrue();

    // User: cannot edit through panel helpers
    expect(canEditAccount(EClientRole.CLIENT, EClientRole.CLIENT, "user-1", "user-1")).toBeFalse();
  });
});
