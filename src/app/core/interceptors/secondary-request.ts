import { HttpContext, HttpContextToken } from "@angular/common/http";

/**
 * Marks a request that only completes a page (e.g. the last contact in a client
 * profile). A 403 on it must not take the user away from that page.
 */
export const SECONDARY_REQUEST = new HttpContextToken<boolean>(() => false);

export function secondaryRequest(): HttpContext {
  return new HttpContext().set(SECONDARY_REQUEST, true);
}
