import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  findUnresolvedInDraft,
  resolveDraft,
  resolveText,
  type ResolutionContext
} from "../src/variables/resolver.js";
import type { Variable } from "../src/models/variable.model.js";
import type { ExecuteRequestInput } from "../src/models/execute.model.js";

function listVariable(name: string, values: string[], overrides: Record<string, string[]> = {}): Variable {
  return {
    id: crypto.randomUUID(),
    name,
    source: { type: "list", values },
    environmentOverrides: overrides,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  };
}

function context(variables: Variable[], activeEnvironmentId: string | null = null): ResolutionContext {
  return { variables, activeEnvironmentId };
}

describe("resolveText — basic substitution", () => {
  it("replaces a matching token with its value", () => {
    const ctx = context([listVariable("USERNAME", ["alex"])]);
    expect(resolveText("hello $USERNAME$", ctx)).toBe("hello alex");
  });

  it("leaves an unknown token literal", () => {
    const ctx = context([]);
    expect(resolveText("hello $UNKNOWN$", ctx)).toBe("hello $UNKNOWN$");
  });

  it("leaves a token literal when the variable's pool is empty", () => {
    const ctx = context([listVariable("EMPTY", [])]);
    expect(resolveText("$EMPTY$", ctx)).toBe("$EMPTY$");
  });

  it("does not treat plain text as a token", () => {
    const ctx = context([listVariable("USERNAME", ["alex"])]);
    expect(resolveText("price is $50 today", ctx)).toBe("price is $50 today");
  });

  it("resolves multiple distinct tokens in one string", () => {
    const ctx = context([listVariable("A", ["1"]), listVariable("B", ["2"])]);
    expect(resolveText("$A$-$B$", ctx)).toBe("1-2");
  });
});

describe("resolveText — random selection", () => {
  it("picks a value from the variable's pool", () => {
    const ctx = context([listVariable("USERNAME", ["alex", "sam", "jo"])]);
    const result = resolveText("$USERNAME$", ctx);
    expect(["alex", "sam", "jo"]).toContain(result);
  });

  it("varies across many resolutions of a multi-value pool", () => {
    const ctx = context([listVariable("USERNAME", ["alex", "sam", "jo", "kim", "lee"])]);
    const results = new Set(Array.from({ length: 60 }, () => resolveText("$USERNAME$", ctx)));
    expect(results.size).toBeGreaterThan(1);
  });
});

describe("resolveText — memoization within one call", () => {
  it("resolves the same token to the same value across occurrences", () => {
    const ctx = context([listVariable("USERNAME", ["alex", "sam", "jo", "kim", "lee", "pat", "ana"])]);
    const cache = new Map<string, string>();
    const first = resolveText("$USERNAME$", ctx, cache);
    const second = resolveText("$USERNAME$", ctx, cache);
    expect(second).toBe(first);
  });

  it("resolves a random-generator variable to the same value across occurrences in one call", () => {
    const ctx = context([
      {
        id: crypto.randomUUID(),
        name: "REQ_ID",
        source: { type: "random", generator: "uuid", config: {} },
        environmentOverrides: {},
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z"
      }
    ]);
    const cache = new Map<string, string>();
    const a = resolveText("$REQ_ID$", ctx, cache);
    const b = resolveText("$REQ_ID$", ctx, cache);
    expect(a).toBe(b);
  });

  it("without a shared cache, a fresh call may pick a different value", () => {
    const ctx = context([listVariable("USERNAME", ["alex", "sam", "jo", "kim", "lee", "pat", "ana", "meg"])]);
    const results = new Set(Array.from({ length: 60 }, () => resolveText("$USERNAME$", ctx)));
    expect(results.size).toBeGreaterThan(1);
  });
});

describe("resolveText — environment overrides", () => {
  it("uses the active environment's override pool when present", () => {
    const ctx = context(
      [listVariable("BASE_URL", ["https://default.example.com"], { env1: ["https://staging.example.com"] })],
      "env1"
    );
    expect(resolveText("$BASE_URL$", ctx)).toBe("https://staging.example.com");
  });

  it("falls back to the default pool when the active environment has no override", () => {
    const ctx = context([listVariable("BASE_URL", ["https://default.example.com"], {})], "env1");
    expect(resolveText("$BASE_URL$", ctx)).toBe("https://default.example.com");
  });

  it("falls back to the default pool when no environment is active", () => {
    const ctx = context([
      listVariable("BASE_URL", ["https://default.example.com"], { env1: ["https://staging.example.com"] })
    ]);
    expect(resolveText("$BASE_URL$", ctx)).toBe("https://default.example.com");
  });
});

describe("resolveText — nested resolution and cycles", () => {
  it("resolves a variable whose value references another variable", () => {
    const ctx = context([listVariable("GREETING", ["hello $NAME$"]), listVariable("NAME", ["ada"])]);
    expect(resolveText("$GREETING$", ctx)).toBe("hello ada");
  });

  it("does not infinite-loop on a direct self-reference", () => {
    const ctx = context([listVariable("SELF", ["$SELF$"])]);
    expect(resolveText("$SELF$", ctx)).toBe("$SELF$");
  });

  it("does not infinite-loop on a mutual cycle", () => {
    const ctx = context([listVariable("A", ["$B$"]), listVariable("B", ["$A$"])]);
    // Must terminate and return something — the exact literal isn't the
    // point, not hanging or throwing is.
    expect(() => resolveText("$A$", ctx)).not.toThrow();
    expect(typeof resolveText("$A$", ctx)).toBe("string");
  });
});

describe("resolveDraft", () => {
  function draft(overrides: Partial<ExecuteRequestInput> = {}): ExecuteRequestInput {
    return {
      method: "GET",
      baseUrl: "",
      route: "",
      headers: [],
      queryParams: [],
      pathParams: [],
      body: { mode: "none" },
      extractionRules: [],
      ...overrides
    };
  }

  it("resolves baseUrl, route, headers, query params, path params and json body", () => {
    const ctx = context([
      listVariable("HOST", ["https://api.example.com"]),
      listVariable("ID", ["42"]),
      listVariable("TOKEN", ["secret-abc"]),
      listVariable("NAME", ["Ada"])
    ]);

    const resolved = resolveDraft(
      draft({
        baseUrl: "$HOST$",
        route: "/users/{id}",
        pathParams: [{ id: "1", name: "id", value: "$ID$" }],
        headers: [{ id: "1", name: "X-Token", value: "$TOKEN$", enabled: true }],
        queryParams: [{ id: "1", name: "q", value: "$NAME$", enabled: true, required: false, type: "string" }],
        body: { mode: "json", content: '{"name":"$NAME$"}' }
      }),
      ctx
    );

    expect(resolved.baseUrl).toBe("https://api.example.com");
    expect(resolved.pathParams[0].value).toBe("42");
    expect(resolved.headers[0].value).toBe("secret-abc");
    expect(resolved.queryParams[0].value).toBe("Ada");
    expect(resolved.body).toEqual({ mode: "json", content: '{"name":"Ada"}' });
  });

  it("resolves form-urlencoded and multipart field values", () => {
    const ctx = context([listVariable("VALUE", ["resolved"])]);

    const form = resolveDraft(
      draft({ body: { mode: "form-urlencoded", fields: [{ id: "1", name: "a", value: "$VALUE$", enabled: true }] } }),
      ctx
    );
    expect(form.body).toEqual({
      mode: "form-urlencoded",
      fields: [{ id: "1", name: "a", value: "resolved", enabled: true }]
    });

    const multipart = resolveDraft(
      draft({ body: { mode: "multipart", fields: [{ id: "1", name: "a", value: "$VALUE$", enabled: true }] } }),
      ctx
    );
    expect(multipart.body).toEqual({
      mode: "multipart",
      fields: [{ id: "1", name: "a", value: "resolved", enabled: true }]
    });
  });

  it("keeps a single variable consistent across every field it appears in", () => {
    const ctx = context([listVariable("USER_ID", ["1", "2", "3", "4", "5", "6", "7", "8"])]);

    const resolved = resolveDraft(
      draft({
        route: "/users/{id}",
        pathParams: [{ id: "1", name: "id", value: "$USER_ID$" }],
        body: { mode: "json", content: '{"userId":"$USER_ID$"}' }
      }),
      ctx
    );

    const bodyContent = resolved.body.mode === "json" ? resolved.body.content : "";
    expect(bodyContent).toContain(resolved.pathParams[0].value);
  });
});

describe("findUnresolvedInDraft", () => {
  it("reports tokens that had no matching variable", () => {
    const draft: ExecuteRequestInput = {
      method: "GET",
      baseUrl: "$MISSING_HOST$",
      route: "/x/{y}",
      headers: [{ id: "1", name: "X", value: "$MISSING_TOKEN$", enabled: true }],
      queryParams: [],
      pathParams: [],
      body: { mode: "none" },
      extractionRules: []
    };

    expect(findUnresolvedInDraft(draft).sort()).toEqual(["MISSING_HOST", "MISSING_TOKEN"]);
  });

  it("reports nothing once every token resolves", () => {
    const ctx = context([listVariable("HOST", ["https://api.example.com"])]);
    const resolved = resolveDraft(
      {
        method: "GET",
        baseUrl: "$HOST$",
        route: "",
        headers: [],
        queryParams: [],
        pathParams: [],
        body: { mode: "none" },
        extractionRules: []
      },
      ctx
    );
    expect(findUnresolvedInDraft(resolved)).toEqual([]);
  });
});
