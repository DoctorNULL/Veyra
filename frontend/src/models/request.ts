/** Mirrors the backend request/category models (backend/src/models/request.model.ts). */

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
export type ComputationalPower = "low" | "mid" | "high";
export type Destructiveness = "safe" | "potentially_destructive" | "destructive";

export interface Header {
  id: string;
  name: string;
  value: string;
  enabled: boolean;
}

export interface QueryParam {
  id: string;
  name: string;
  value: string;
  enabled: boolean;
  required: boolean;
  type: "string" | "number" | "boolean" | "array";
}

export interface PathParam {
  id: string;
  name: string;
  value: string;
}

export type RequestBody =
  | { mode: "none" }
  | { mode: "json"; content: string }
  | { mode: "form-urlencoded"; fields: Header[] }
  | { mode: "multipart"; fields: Header[] }
  | { mode: "raw"; content: string; contentType: string };

export interface ValidResponseExample {
  expectedStatusCode: number;
  expectedContentType: string;
  body: string;
}

export interface ExtractionRule {
  id: string;
  variableName: string;
  jsonPath: string;
}

export interface RequestDefinition {
  id: string;
  categoryId: string | null;
  name: string;
  description: string;
  method: HttpMethod;
  baseUrl: string;
  route: string;
  headers: Header[];
  queryParams: QueryParam[];
  pathParams: PathParam[];
  body: RequestBody;
  validResponseExample: ValidResponseExample | null;
  extractionRules: ExtractionRule[];
  expectedResponseTimeMs: number;
  computationalPower: ComputationalPower;
  destructiveness: Destructiveness;
  /** TLS-verification override (Phase 12); `null` inherits from the environment/project. */
  verifyTls: boolean | null;
  createdAt: string;
  updatedAt: string;
}

export type RequestDraft = Omit<RequestDefinition, "id" | "createdAt" | "updatedAt">;

export interface Category {
  id: string;
  name: string;
  description?: string;
  parentId?: string | null;
  order?: number;
  tags?: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface CreateCategoryInput {
  name: string;
  description?: string;
  parentId?: string | null;
  order?: number;
  tags?: string[];
}

export interface UpdateCategoryInput {
  name?: string;
  description?: string;
  parentId?: string | null;
  order?: number;
  tags?: string[];
}

export interface CategoryStats {
  categoryId: string;
  requestCount: number;
  testCount: number;
  lastExecution: string | null;
  successRate: number | null; // percentage e.g. 95.5
  avgResponseTimeMs: number | null;
}

export type EngineErrorType = "invalid_url" | "dns" | "connection" | "tls" | "timeout" | "unknown";

export interface CookieChange {
  name: string;
  domain: string;
  action: "added" | "updated" | "deleted" | "expired" | "ignored";
  /** Only present for "ignored" — why the jar declined to store this cookie. */
  reason?: string;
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
  ok: boolean;
  request: DispatchedRequestInfo;
  response?: {
    statusCode: number;
    statusText: string;
    headers: Record<string, string>;
    body: string;
    bodySize: number;
  };
  timingMs?: number;
  error?: { type: EngineErrorType; message: string };
  /** Whether TLS was actually verified for this dispatch (Phase 12) — the resolved effective value. */
  tlsVerified?: boolean;
  extracted?: Array<{ variableName: string; jsonPath: string; value?: string; error?: string }>;
  authRetry?: { attempted: boolean; succeeded: boolean; strategy?: "refresh" | "login" | "fallback" };
  cookiesCaptured?: Array<{ name: string; domain: string }>;
  /** Cookie Inspector (Phase 12): every jar change this one response caused, and any rejections. */
  cookieChanges?: CookieChange[];
  timeline?: RequestTimelineStep[];
  securityAudit?: SecurityAuditOutcome;
  performanceAudit?: PerformanceAuditOutcome;
}

let idCounter = 0;

/** Client-side id for a not-yet-saved array row (headers, params, form fields). */
export function makeLocalId(): string {
  idCounter += 1;
  return `local-${Date.now()}-${idCounter}`;
}

export function emptyHeader(): Header {
  return { id: makeLocalId(), name: "", value: "", enabled: true };
}

export function emptyQueryParam(): QueryParam {
  return { id: makeLocalId(), name: "", value: "", enabled: true, required: false, type: "string" };
}

export function emptyPathParam(): PathParam {
  return { id: makeLocalId(), name: "", value: "" };
}

export function emptyExtractionRule(): ExtractionRule {
  return { id: makeLocalId(), variableName: "", jsonPath: "" };
}
