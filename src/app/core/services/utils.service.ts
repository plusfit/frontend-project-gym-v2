import { isPlatformBrowser } from "@angular/common";
import { Inject, Injectable, PLATFORM_ID } from "@angular/core";
import { JwtHelperService } from "@auth0/angular-jwt";
import {
  decodeJwtPayload,
  getRoleFromToken,
  isAdminToken,
  isPanelToken,
  isTrainerToken,
} from "@core/utilities/jwt-role.helper";

/**
 * The UtilsService provides utility methods for common tasks.
 */
@Injectable({
  providedIn: "root",
})
export class UtilsService {
  /**
   * The JWT helper service for the utility service.
   */
  jwtHelper = new JwtHelperService();

  /**
   * Creates an instance of the UtilsService class.
   * @param {object} platformId - The platform ID to use for the service.
   */
  constructor(@Inject(PLATFORM_ID) private platformId: object) {}

  /**
   * Returns whether the current platform is a browser.
   * @returns Whether the current platform is a browser.
   */
  get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  /**
   * Clears authentication storage if the current platform is a browser.
   */
  cleanStorage(): void {
    if (this.isBrowser) {
      sessionStorage.clear();
      sessionStorage.removeItem("auth");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("userId");
      localStorage.removeItem("auth");
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("token");
      localStorage.removeItem("userId");
    }
  }

  /**
   * Returns whether the specified JWT token is expired.
   * @param {string} token The JWT token to check.
   * @returns Whether the specified JWT token is expired.
   */
  isTokenExpired(token: string): boolean {
    if (!token) {
      return true;
    }

    try {
      return this.jwtHelper.isTokenExpired(token);
    } catch {
      return true;
    }
  }

  /**
   * Returns the role claim from the specified JWT token, or null if unavailable.
   */
  getRoleFromToken(token: string | null | undefined): string | null {
    return getRoleFromToken(token);
  }

  /**
   * Returns whether the specified JWT token belongs strictly to an Admin user.
   */
  isAdminToken(token: string | null | undefined): boolean {
    return isAdminToken(token);
  }

  /**
   * Returns whether the specified JWT token belongs strictly to a Trainer user.
   */
  isTrainerToken(token: string | null | undefined): boolean {
    return isTrainerToken(token);
  }

  /**
   * Returns whether the specified JWT token belongs to a panel role (Admin or Trainer).
   */
  isPanelToken(token: string | null | undefined): boolean {
    return isPanelToken(token);
  }

  /**
   * Returns the user ID from the specified JWT token.
   * @param {string} token The JWT token to get the user ID from.
   * @returns The user ID from the specified JWT token.
   */
  getUserIdFromToken(token: string): string {
    const decoded = decodeJwtPayload(token);
    const id = decoded?.["id"] ?? decoded?.["_id"];
    return typeof id === "string" ? id : "";
  }
}
