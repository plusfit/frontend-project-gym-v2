import { EClientRole } from "@core/enums/client-role.enum";
import {
  ADMIN_ACCESS_DENIED_MESSAGE,
  AdminAccessDeniedError,
  decodeJwtPayload,
  getRoleFromToken,
  hasValidAdminAuthResponse,
  isAdminAccessDeniedError,
  isAdminRole,
  isAdminToken,
} from "./jwt-role.helper";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.test-signature`;
}

describe("jwt-role.helper", () => {
  it("recognizes exact Admin role in JWT payload", () => {
    const adminToken = createTestJwt({ _id: "1", email: "admin@gym.com", role: EClientRole.ADMIN });

    expect(getRoleFromToken(adminToken)).toBe("Admin");
    expect(isAdminToken(adminToken)).toBeTrue();
    expect(hasValidAdminAuthResponse(adminToken)).toBeTrue();
  });

  it("rejects User role, case mismatches, unknown roles, and missing roles", () => {
    const userToken = createTestJwt({ _id: "2", email: "user@gym.com", role: EClientRole.CLIENT });
    const lowercaseAdminToken = createTestJwt({ _id: "3", role: "admin" });
    const unknownRoleToken = createTestJwt({ _id: "4", role: "Client" });
    const missingRoleToken = createTestJwt({ _id: "5", email: "norole@gym.com" });
    const emptyRoleToken = createTestJwt({ _id: "6", role: "" });

    expect(isAdminToken(userToken)).toBeFalse();
    expect(isAdminToken(lowercaseAdminToken)).toBeFalse();
    expect(isAdminToken(unknownRoleToken)).toBeFalse();
    expect(isAdminToken(missingRoleToken)).toBeFalse();
    expect(isAdminToken(emptyRoleToken)).toBeFalse();
  });

  it("handles null, undefined, empty, and malformed tokens safely without throwing", () => {
    expect(decodeJwtPayload(null)).toBeNull();
    expect(decodeJwtPayload(undefined)).toBeNull();
    expect(decodeJwtPayload("")).toBeNull();
    expect(decodeJwtPayload("not-a-jwt")).toBeNull();
    expect(decodeJwtPayload("a.invalid-base64!.c")).toBeNull();

    expect(isAdminToken(null)).toBeFalse();
    expect(isAdminToken(undefined)).toBeFalse();
    expect(isAdminToken("not-a-jwt")).toBeFalse();
  });

  it("rejects auth response if explicit response role contradicts an Admin JWT", () => {
    const adminToken = createTestJwt({ role: EClientRole.ADMIN });

    expect(hasValidAdminAuthResponse(adminToken, EClientRole.ADMIN)).toBeTrue();
    expect(hasValidAdminAuthResponse(adminToken, EClientRole.CLIENT)).toBeFalse();
    expect(isAdminRole("Admin")).toBeTrue();
    expect(isAdminRole("User")).toBeFalse();
  });

  it("identifies AdminAccessDeniedError instances", () => {
    const err = new AdminAccessDeniedError();
    expect(err.message).toBe(ADMIN_ACCESS_DENIED_MESSAGE);
    expect(isAdminAccessDeniedError(err)).toBeTrue();
    expect(isAdminAccessDeniedError(new Error("other"))).toBeFalse();
  });
});
