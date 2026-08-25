import type { ExecuteRequestInput } from "../models/execute.model.js";
import type { Request } from "../schemas/request.schema.js";

const PATH_PLACEHOLDER = /\{([^{}]+)\}/g;

/** Replace `{name}` placeholders in a route with matching path param values. */
export function substitutePathParams(
  route: string,
  pathParams: ExecuteRequestInput["pathParams"]
): string {
  const byName = new Map(pathParams.map((param) => [param.name, param.value]));

  return route.replace(PATH_PLACEHOLDER, (whole, name: string) => {
    const value = byName.get(name);
    // An unresolved placeholder is left literal rather than thrown: the
    // request still fires (and predictably 404s) instead of the engine
    // refusing to run — a wrong result the user can see beats a swallowed one.
    return value === undefined ? whole : encodeURIComponent(value);
  });
}

function joinUrlParts(baseUrl: string, route: string): string {
  const trimmedBase = baseUrl.replace(/\/+$/, "");
  const trimmedRoute = route.replace(/^\/+/, "");
  if (!trimmedRoute) {
    return trimmedBase;
  }
  return `${trimmedBase}/${trimmedRoute}`;
}

export class InvalidUrlError extends Error {}

/** Resolve base URL + route + path params + enabled query params into one URL. */
export function buildUrl(
  baseUrl: string,
  route: string,
  pathParams: ExecuteRequestInput["pathParams"],
  queryParams: ExecuteRequestInput["queryParams"]
): string {
  const resolvedRoute = substitutePathParams(route, pathParams);
  const combined = joinUrlParts(baseUrl, resolvedRoute);

  let url: URL;
  try {
    url = new URL(combined);
  } catch {
    throw new InvalidUrlError(`"${combined}" is not a valid URL`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new InvalidUrlError(`Unsupported URL scheme "${url.protocol}"`);
  }

  for (const param of queryParams) {
    if (param.enabled && param.name) {
      url.searchParams.append(param.name, param.value);
    }
  }

  return url.toString();
}

/**
 * Resolve just the hostname/path a request would be sent to, for cookie
 * matching (spec Section 18) — cookies must be selected before the request
 * is dispatched, but `buildUrl`'s own errors shouldn't fail the whole
 * execution before the executor's own invalid-URL handling gets a chance to
 * report it properly, so this swallows failures as "no cookies apply".
 */
export function resolveRequestHost(
  baseUrl: string,
  route: string,
  pathParams: ExecuteRequestInput["pathParams"],
  queryParams: ExecuteRequestInput["queryParams"]
): { hostname: string; path: string; isSecureContext: boolean } | null {
  try {
    const url = new URL(buildUrl(baseUrl, route, pathParams, queryParams));
    return { hostname: url.hostname, path: url.pathname, isSecureContext: url.protocol === "https:" };
  } catch {
    return null;
  }
}

/**
 * Merge project-level default headers under request-level headers. Request
 * headers win on a case-insensitive name collision (spec Section 7), and
 * disabled headers from either source are dropped entirely.
 */
export function mergeHeaders(
  defaultHeaders: ExecuteRequestInput["headers"],
  requestHeaders: ExecuteRequestInput["headers"]
): Record<string, string> {
  const merged = new Map<string, { name: string; value: string }>();

  for (const header of [...defaultHeaders, ...requestHeaders]) {
    if (header.enabled && header.name) {
      merged.set(header.name.toLowerCase(), { name: header.name, value: header.value });
    }
  }

  return Object.fromEntries([...merged.values()].map(({ name, value }) => [name, value]));
}

export function hasHeader(headers: Record<string, string>, name: string): boolean {
  const target = name.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === target);
}

/**
 * A saved `Request` is a structural superset of `ExecuteRequestInput` — this
 * is a plain field pass-through, not a re-validation, so Phase 6's test
 * runner can dispatch a saved request the same way the frontend dispatches
 * an unsaved draft.
 */
export function toExecuteInput(request: Request): ExecuteRequestInput {
  return {
    method: request.method,
    baseUrl: request.baseUrl,
    route: request.route,
    headers: request.headers,
    queryParams: request.queryParams,
    pathParams: request.pathParams,
    body: request.body,
    extractionRules: request.extractionRules,
    verifyTls: request.verifyTls
  };
}

export interface BuiltBody {
  data: unknown;
  /** Content-Type implied by the body mode; only applied if not already set explicitly. */
  contentType?: string;
}

/** Turn a request body definition into the payload axios should send. */
export function buildBody(body: ExecuteRequestInput["body"]): BuiltBody {
  switch (body.mode) {
    case "none":
      return { data: undefined };

    case "json":
      return { data: body.content, contentType: "application/json" };

    case "raw":
      return { data: body.content, contentType: body.contentType || "text/plain" };

    case "form-urlencoded": {
      const params = new URLSearchParams();
      for (const field of body.fields) {
        if (field.enabled && field.name) {
          params.append(field.name, field.value);
        }
      }
      return { data: params, contentType: "application/x-www-form-urlencoded" };
    }

    case "multipart": {
      const form = new FormData();
      for (const field of body.fields) {
        if (field.enabled && field.name) {
          form.append(field.name, field.value);
        }
      }
      // No contentType: letting the FormData/axios pipeline set its own
      // boundary is required for multipart to parse on the receiving end.
      return { data: form };
    }
  }
}
