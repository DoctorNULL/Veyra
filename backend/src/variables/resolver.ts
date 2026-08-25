import type { ExecuteRequestInput } from "../models/execute.model.js";
import type { Variable } from "../models/variable.model.js";
import { generate } from "./randomValues.js";

export interface ResolutionContext {
  variables: Variable[];
  activeEnvironmentId: string | null;
}

const VARIABLE_TOKEN = /\$([A-Za-z_][A-Za-z0-9_]*)\$/g;
/** Belt-and-suspenders alongside the visited-set cycle guard (spec Section 14). */
const MAX_RESOLUTION_DEPTH = 25;

/**
 * Resolves one variable's own value: an environment override pool if the
 * active environment defines one, else the variable's default pool, else a
 * freshly generated random value. Never throws — an empty pool yields
 * `undefined`, which the caller treats as "leave the token literal".
 */
function resolveOwnValue(variable: Variable, activeEnvironmentId: string | null): string | undefined {
  if (variable.source.type === "random") {
    return generate(variable.source.generator, variable.source.config);
  }

  const overridePool = activeEnvironmentId ? variable.environmentOverrides[activeEnvironmentId] : undefined;
  const pool = overridePool && overridePool.length > 0 ? overridePool : variable.source.values;
  if (pool.length === 0) {
    return undefined;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Expands every `$NAME$` token in `text`. Resolved values are cached in
 * `cache` for the lifetime of one `resolveDraft()` call, so the same
 * variable referenced twice in one request (e.g. in both the URL and the
 * body) yields the same value, and so a variable is only ever picked/
 * generated once per execution rather than once per occurrence.
 *
 * `visiting` guards against a variable's value referencing itself, directly
 * or transitively, which would otherwise recurse forever.
 */
export function resolveText(
  text: string,
  context: ResolutionContext,
  cache: Map<string, string> = new Map(),
  visiting: Set<string> = new Set(),
  depth = 0
): string {
  if (!text || depth >= MAX_RESOLUTION_DEPTH) {
    return text;
  }

  return text.replace(VARIABLE_TOKEN, (whole, name: string) => {
    if (visiting.has(name)) {
      // Cycle detected — leave the token literal rather than recursing forever.
      return whole;
    }

    const cached = cache.get(name);
    if (cached !== undefined) {
      return cached;
    }

    const variable = context.variables.find((v) => v.name === name);
    if (!variable) {
      return whole;
    }

    const ownValue = resolveOwnValue(variable, context.activeEnvironmentId);
    if (ownValue === undefined) {
      return whole;
    }

    visiting.add(name);
    const resolved = resolveText(ownValue, context, cache, visiting, depth + 1);
    visiting.delete(name);

    cache.set(name, resolved);
    return resolved;
  });
}

/** Every `$NAME$` token still present in `text` after resolution — for diagnostics. */
export function findUnresolvedTokens(text: string): string[] {
  return [...text.matchAll(VARIABLE_TOKEN)].map((match) => match[1]);
}

/**
 * Resolves every string field of a request draft that may contain `$NAME$`
 * tokens. Accepts an external `cache` so a caller resolving other text
 * alongside the draft in the same execution (e.g. project default headers)
 * can share it — a variable referenced in both places still resolves to the
 * same value for that one execution.
 */
export function resolveDraft(
  draft: ExecuteRequestInput,
  context: ResolutionContext,
  cache: Map<string, string> = new Map()
): ExecuteRequestInput {
  const resolve = (text: string) => resolveText(text, context, cache);

  const resolved: ExecuteRequestInput = {
    ...draft,
    baseUrl: resolve(draft.baseUrl),
    route: resolve(draft.route),
    headers: draft.headers.map((h) => ({ ...h, value: resolve(h.value) })),
    queryParams: draft.queryParams.map((q) => ({ ...q, value: resolve(q.value) })),
    pathParams: draft.pathParams.map((p) => ({ ...p, value: resolve(p.value) })),
    body: resolveBody(draft.body, resolve)
  };

  return resolved;
}

function resolveBody(
  body: ExecuteRequestInput["body"],
  resolve: (text: string) => string
): ExecuteRequestInput["body"] {
  switch (body.mode) {
    case "none":
      return body;
    case "json":
      return { ...body, content: resolve(body.content) };
    case "raw":
      return { ...body, content: resolve(body.content) };
    case "form-urlencoded":
    case "multipart":
      return { ...body, fields: body.fields.map((f) => ({ ...f, value: resolve(f.value) })) };
  }
}

/** Collects every `$NAME$` token left unresolved across a whole resolved draft, for UI diagnostics. */
export function findUnresolvedInDraft(draft: ExecuteRequestInput): string[] {
  const texts = [
    draft.baseUrl,
    draft.route,
    ...draft.headers.map((h) => h.value),
    ...draft.queryParams.map((q) => q.value),
    ...draft.pathParams.map((p) => p.value),
    draft.body.mode === "json" || draft.body.mode === "raw" ? draft.body.content : "",
    draft.body.mode === "form-urlencoded" || draft.body.mode === "multipart"
      ? draft.body.fields.map((f) => f.value).join(" ")
      : ""
  ];

  return [...new Set(texts.flatMap(findUnresolvedTokens))];
}
