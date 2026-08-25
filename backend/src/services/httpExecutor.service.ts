import https from "node:https";
import axios, { type AxiosError } from "axios";
import type { ExecuteRequestInput, ExecuteResult, EngineErrorType } from "../models/execute.model.js";
import { parseSetCookieHeader, type ParsedCookie, type RejectedCookie } from "../cookies/cookieJar.js";
import { buildBody, buildUrl, hasHeader, mergeHeaders, InvalidUrlError } from "./requestBuilder.service.js";

export interface ExecuteOptions {
  timeoutMs: number;
  followRedirects: boolean;
  verifyTls: boolean;
  defaultHeaders: ExecuteRequestInput["headers"];
}

/** A response over this size is truncated rather than held fully in memory (spec Section 51/55). */
const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;

// TLS agents are cheap to reuse and expensive to recreate per request
// (session/connection reuse), and there are only ever two possible settings.
const insecureAgent = new https.Agent({ rejectUnauthorized: false });
const secureAgent = new https.Agent({ rejectUnauthorized: true });

/**
 * Executes a single HTTP request built from a request definition. This is the
 * shared engine other phases build on: Phase 6 runs it per generated test,
 * Phase 7 runs it under concurrency for stress testing (bypassing
 * ExecuteService — see stress/stressRunner.service.ts's header comment).
 */
export class HttpExecutorService {
  async execute(draft: ExecuteRequestInput, options: ExecuteOptions): Promise<ExecuteResult> {
    let url: string;
    try {
      url = buildUrl(draft.baseUrl, draft.route, draft.pathParams, draft.queryParams);
    } catch (error) {
      return {
        ok: false,
        request: { method: draft.method, url: `${draft.baseUrl}${draft.route}`, headers: {} },
        error: {
          type: "invalid_url",
          message: error instanceof InvalidUrlError ? error.message : "Invalid URL"
        }
      };
    }

    const headers = mergeHeaders(options.defaultHeaders, draft.headers);
    const { data, contentType } = buildBody(draft.body);
    if (contentType && !hasHeader(headers, "content-type")) {
      headers["Content-Type"] = contentType;
    }

    const request = { method: draft.method, url, headers };
    const startedAt = performance.now();

    try {
      const response = await axios.request({
        method: draft.method,
        url,
        headers,
        data,
        timeout: options.timeoutMs,
        maxRedirects: options.followRedirects ? 5 : 0,
        // Status is judged by the caller (assertions arrive in Phase 6) — a
        // 500 is a completed request, not an axios-level failure.
        validateStatus: () => true,
        httpsAgent: options.verifyTls ? secureAgent : insecureAgent,
        maxContentLength: MAX_RESPONSE_BYTES,
        maxBodyLength: MAX_RESPONSE_BYTES,
        // Disable axios's automatic JSON parsing so the body always comes
        // back as the raw text actually sent, regardless of content-type.
        transformResponse: [(responseData: unknown) => responseData]
      });

      const timingMs = performance.now() - startedAt;
      const body = typeof response.data === "string" ? response.data : "";

      return {
        ok: true,
        request,
        response: {
          statusCode: response.status,
          statusText: response.statusText,
          headers: normalizeResponseHeaders(response.headers),
          body,
          bodySize: Buffer.byteLength(body),
          ...parseSetCookies(response.headers, url)
        },
        timingMs,
        tlsVerified: options.verifyTls
      };
    } catch (error) {
      const timingMs = performance.now() - startedAt;
      return {
        ok: false,
        request,
        timingMs,
        tlsVerified: options.verifyTls,
        error: classifyError(error)
      };
    }
  }
}

/**
 * `set-cookie` is the one header that must never be comma-joined (a joined
 * `Expires=Wed, 21 Oct...` date becomes ambiguous) — parsed here directly
 * from axios's raw (pre-normalization) header value, separately from the
 * flattened `headers` dict above which is display-oriented only. Splits into
 * successfully-parsed cookies and ones the jar declined (e.g. a cross-host
 * `Domain`), so the Cookie Inspector can show both.
 */
function parseSetCookies(
  headers: unknown,
  requestUrl: string
): { setCookies?: ParsedCookie[]; rejectedCookies?: RejectedCookie[] } {
  if (!headers || typeof headers !== "object") {
    return {};
  }
  const raw = (headers as Record<string, unknown>)["set-cookie"];
  if (raw === undefined) {
    return {};
  }
  const values = Array.isArray(raw) ? raw : [String(raw)];
  const hostname = safeHostname(requestUrl);
  const results = values.map((value) => parseSetCookieHeader(String(value), hostname));

  const setCookies = results.filter((r): r is ParsedCookie => r !== null && !("reason" in r));
  const rejectedCookies = results.filter((r): r is RejectedCookie => r !== null && "reason" in r);

  return {
    setCookies: setCookies.length > 0 ? setCookies : undefined,
    rejectedCookies: rejectedCookies.length > 0 ? rejectedCookies : undefined
  };
}

function safeHostname(requestUrl: string): string {
  try {
    return new URL(requestUrl).hostname;
  } catch {
    return "";
  }
}

function normalizeResponseHeaders(headers: unknown): Record<string, string> {
  const output: Record<string, string> = {};
  if (headers && typeof headers === "object") {
    for (const [key, value] of Object.entries(headers as Record<string, unknown>)) {
      output[key] = Array.isArray(value) ? value.join(", ") : String(value);
    }
  }
  return output;
}

const TLS_ERROR_CODES = new Set([
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "CERT_HAS_EXPIRED",
  "ERR_TLS_CERT_ALTNAME_INVALID"
]);

/** Distinguish DNS/connection/TLS/timeout failures (spec Section 31) from a generic error. */
export function classifyError(error: unknown): { type: EngineErrorType; message: string } {
  if (!axios.isAxiosError(error)) {
    return { type: "unknown", message: error instanceof Error ? error.message : "Unknown error" };
  }

  const axiosError = error as AxiosError;
  const code = axiosError.code ?? "";
  const message = axiosError.message;

  if (code === "ECONNABORTED" || /timeout/i.test(message)) {
    return { type: "timeout", message: `Request timed out: ${message}` };
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return { type: "dns", message: `DNS lookup failed: ${message}` };
  }
  if (code === "ECONNREFUSED" || code === "ECONNRESET" || code === "EHOSTUNREACH" || code === "ENETUNREACH") {
    return { type: "connection", message: `Connection failed: ${message}` };
  }
  if (code.startsWith("CERT_") || code.startsWith("ERR_TLS") || TLS_ERROR_CODES.has(code)) {
    return { type: "tls", message: `TLS error: ${message}` };
  }

  return { type: "unknown", message };
}
