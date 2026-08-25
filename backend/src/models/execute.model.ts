import type { ParsedCookie, RejectedCookie } from "../cookies/cookieJar.js";

/** Draft request shape accepted by the execute endpoint — no id/name required. */
export interface ExecuteRequestInput {
  method: string;
  baseUrl: string;
  route: string;
  headers: Array<{ id: string; name: string; value: string; enabled: boolean }>;
  queryParams: Array<{ id: string; name: string; value: string; enabled: boolean }>;
  pathParams: Array<{ id: string; name: string; value: string }>;
  body:
    | { mode: "none" }
    | { mode: "json"; content: string }
    | { mode: "form-urlencoded"; fields: Array<{ name: string; value: string; enabled: boolean }> }
    | { mode: "multipart"; fields: Array<{ name: string; value: string; enabled: boolean }> }
    | { mode: "raw"; content: string; contentType: string };
  extractionRules: Array<{ id: string; variableName: string; jsonPath: string }>;
  /** TLS-verification override (Phase 12); `null` inherits from environment/project. */
  verifyTls: boolean | null;
}

export type EngineErrorType = "invalid_url" | "dns" | "connection" | "tls" | "timeout" | "unknown";

export interface ExtractionOutcome {
  variableName: string;
  jsonPath: string;
  value?: string;
  error?: string;
}

export interface RequestTimelineStep {
  phase: "variables" | "auth" | "connection" | "dispatch" | "response" | "extraction";
  title: string;
  description: string;
  durationMs?: number;
  status: "success" | "warning" | "error" | "skipped";
}

export interface SecurityAuditOutcome {
  hasHsts: boolean;
  hasCsp: boolean;
  hasCors: boolean;
  corsOrigin?: string;
  hasContentTypeOptions: boolean;
  hasXFrameOptions: boolean;
  isTlsEncrypted: boolean;
  isTlsVerified: boolean;
  score: number; // 0-100
}

export interface PerformanceAuditOutcome {
  expectedSlaMs: number;
  actualTimingMs: number;
  slaPassed: boolean;
  dnsEstimatedMs?: number;
  tlsEstimatedMs?: number;
  ttfbEstimatedMs?: number;
  downloadEstimatedMs?: number;
}

export interface DispatchedRequestInfo {
  method: string;
  url: string;
  originalUrl?: string;
  resolvedUrl?: string;
  protocol?: string;
  host?: string;
  port?: string;
  path?: string;
  queryString?: string;
  headers: Record<string, string>;
  body?: string;
  contentLength?: number;
  variablesResolved?: Array<{ name: string; original: string; resolved: string }>;
  cookiesSent?: Array<{ name: string; value: string }>;
}

export interface ExecuteResult {
  /** Whether the HTTP round-trip completed at all — false only for network/engine-level failure. */
  ok: boolean;
  request: DispatchedRequestInfo;
  response?: {
    statusCode: number;
    statusText: string;
    headers: Record<string, string>;
    body: string;
    bodySize: number;
    /** Parsed `Set-Cookie` headers, before jar persistence — see cookies/cookieJar.ts. */
    setCookies?: ParsedCookie[];
    /** `Set-Cookie` headers this jar declined to store (e.g. a cross-host `Domain`), and why. */
    rejectedCookies?: RejectedCookie[];
  };
  /** Present whenever a request was actually dispatched, success or failure. */
  timingMs?: number;
  error?: {
    type: EngineErrorType;
    message: string;
  };
  /** Whether the certificate was actually verified for this dispatch (Phase 12) — the resolved
   *  effective value (request > environment > project), not just the project's raw setting.
   *  Present whenever a request was actually dispatched (mirrors `timingMs`). */
  tlsVerified?: boolean;
  /** Present whenever extraction rules were configured and a response body was available. */
  extracted?: ExtractionOutcome[];
  /** Present whenever this project has authentication enabled and the request 401'd. */
  authRetry?: {
    attempted: boolean;
    succeeded: boolean;
    strategy?: "refresh" | "login" | "fallback";
  };
  /** Cookies newly captured from this response and stored into the project's jar. */
  cookiesCaptured?: Array<{ name: string; domain: string }>;
  /** Cookie Inspector (Phase 12): every jar change this one response caused, and any rejections. */
  cookieChanges?: CookieChange[];
  /** Detailed lifecycle step timeline. */
  timeline?: RequestTimelineStep[];
  /** Security and header quality audit. */
  securityAudit?: SecurityAuditOutcome;
  /** Performance SLA audit. */
  performanceAudit?: PerformanceAuditOutcome;
}

export interface CookieChange {
  name: string;
  domain: string;
  action: "added" | "updated" | "deleted" | "expired" | "ignored";
  /** Only present for "ignored" — why the jar declined to store this cookie. */
  reason?: string;
}
