/** Mirrors the backend authentication/cookie models (backend/src/models/authentication.model.ts, cookie.model.ts). */

export type InjectionLocation = "header" | "queryParam" | "body";

export const INJECTION_LOCATION_LABELS: Record<InjectionLocation, string> = {
  header: "Header",
  queryParam: "Query parameter",
  body: "Body field"
};

export interface AuthenticationConfig {
  enabled: boolean;
  loginRequestId: string | null;
  refreshRequestId: string | null;
  fallbackLoginRequestId: string | null;
  tokenVariableName: string;
  injectionLocation: InjectionLocation;
  injectionName: string;
  injectionValueTemplate: string;
  refreshOn401: boolean;
  reauthTriggerKeyword: string | null;
}

export function emptyAuthenticationConfig(): AuthenticationConfig {
  return {
    enabled: false,
    loginRequestId: null,
    refreshRequestId: null,
    fallbackLoginRequestId: null,
    tokenVariableName: "ACCESS_TOKEN",
    injectionLocation: "header",
    injectionName: "Authorization",
    injectionValueTemplate: "Bearer $ACCESS_TOKEN$",
    refreshOn401: true,
    reauthTriggerKeyword: "Expired"
  };
}

export type SameSite = "Strict" | "Lax" | "None";
export type CookiePriority = "Low" | "Medium" | "High";

export interface Cookie {
  id: string;
  name: string;
  value: string;
  domain: string;
  path: string;
  expiresAt: string | null;
  secure: boolean;
  httpOnly: boolean;
  sameSite: SameSite | null;
  priority: CookiePriority | null;
  /** True when captured without an explicit Domain attribute — requires exact-host match. */
  hostOnly: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Fields the user supplies when manually adding a cookie (identity/timestamp are server-assigned). */
export type CreateCookieInput = Omit<Cookie, "id" | "createdAt" | "updatedAt">;

/** All fields optional for PATCH-style edit-in-place. */
export type UpdateCookieInput = Partial<CreateCookieInput>;
