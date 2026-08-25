import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { generateTestCases, inferShallowJsonSchema } from "../src/testing/testGenerator.js";
import type { Request } from "../src/schemas/request.schema.js";

function request(overrides: Partial<Request> = {}): Request {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    categoryId: null,
    name: "Get widget",
    description: "",
    method: "GET",
    baseUrl: "http://example.test",
    route: "/widget",
    headers: [],
    queryParams: [],
    pathParams: [],
    body: { mode: "none" },
    validResponseExample: null,
    extractionRules: [],
    expectedResponseTimeMs: 1000,
    computationalPower: "mid",
    destructiveness: "safe",
    verifyTls: null,
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}

describe("inferShallowJsonSchema", () => {
  it("infers top-level key types from a JSON object body", () => {
    const schema = inferShallowJsonSchema(JSON.stringify({ id: 1, name: "widget", active: true }));
    expect(schema).toEqual({
      type: "object",
      properties: {
        id: { type: "integer" },
        name: { type: "string" },
        active: { type: "boolean" }
      },
      required: ["id", "name", "active"]
    });
  });

  it("returns null for a non-JSON body", () => {
    expect(inferShallowJsonSchema("not json")).toBeNull();
  });

  it("returns null for a top-level JSON array", () => {
    expect(inferShallowJsonSchema("[1,2,3]")).toBeNull();
  });

  it("does not recurse into nested objects/arrays", () => {
    const schema = inferShallowJsonSchema(JSON.stringify({ nested: { a: 1 }, list: [1, 2] }));
    expect(schema).toEqual({
      type: "object",
      properties: { nested: { type: "object" }, list: { type: "array" } },
      required: ["nested", "list"]
    });
  });
});

describe("generateTestCases", () => {
  it("returns [] when the request has no valid response example", () => {
    expect(generateTestCases(request())).toEqual([]);
  });

  it("generates status and content-type assertions from the example", () => {
    const [draft] = generateTestCases(
      request({
        validResponseExample: { expectedStatusCode: 200, expectedContentType: "application/json", body: "" }
      })
    );

    expect(draft.source).toBe("generated");
    const types = draft.assertions.map((a) => a.type);
    expect(types).toContain("status_code_equals");
    expect(types).toContain("header_contains");
  });

  it("adds a body_json_schema assertion when the example body is a JSON object", () => {
    const [draft] = generateTestCases(
      request({
        validResponseExample: {
          expectedStatusCode: 200,
          expectedContentType: "application/json",
          body: JSON.stringify({ id: 1, name: "widget" })
        }
      })
    );

    expect(draft.assertions.some((a) => a.type === "body_json_schema")).toBe(true);
  });

  it("omits the schema assertion when the example body isn't a JSON object", () => {
    const [draft] = generateTestCases(
      request({
        validResponseExample: { expectedStatusCode: 200, expectedContentType: "text/plain", body: "hello" }
      })
    );

    expect(draft.assertions.some((a) => a.type === "body_json_schema")).toBe(false);
  });

  it("only enables the generated case for a safe request", () => {
    const example = { expectedStatusCode: 200, expectedContentType: "application/json", body: "" };

    const [safeDraft] = generateTestCases(request({ destructiveness: "safe", validResponseExample: example }));
    expect(safeDraft.enabled).toBe(true);

    const [destructiveDraft] = generateTestCases(
      request({ destructiveness: "potentially_destructive", validResponseExample: example })
    );
    expect(destructiveDraft.enabled).toBe(false);
  });

  it("generates removed_fields mutations by omitting JSON body properties and creating empty body", () => {
    const cases = generateTestCases(
      request({
        method: "POST",
        body: { mode: "json", content: JSON.stringify({ username: "alice", email: "alice@example.com", age: 30 }) }
      }),
      { strategies: ["removed_fields"] }
    );

    expect(cases.length).toBe(4); // 3 properties omitted individually + 1 empty JSON body
    expect(cases.some((c) => c.name.includes("Missing 'username'"))).toBe(true);
    expect(cases.some((c) => c.name.includes("Missing 'email'"))).toBe(true);
    expect(cases.some((c) => c.name.includes("Empty JSON Body"))).toBe(true);
    expect(cases.every((c) => c.mutationType === "removed_fields" || c.mutationType === "empty_payload")).toBe(true);

    const missingUserCase = cases.find((c) => c.name.includes("Missing 'username'"))!;
    expect(missingUserCase.body?.mode).toBe("json");
    if (missingUserCase.body?.mode === "json") {
      const parsed = JSON.parse(missingUserCase.body.content);
      expect(parsed.username).toBeUndefined();
      expect(parsed.email).toBe("alice@example.com");
    }
  });

  it("generates added_fields mutations with unexpected keys, type mutations, and probes", () => {
    const cases = generateTestCases(
      request({
        method: "POST",
        body: { mode: "json", content: JSON.stringify({ title: "My Post", count: 5 }) }
      }),
      { strategies: ["added_fields"] }
    );

    expect(cases.length).toBeGreaterThanOrEqual(3);
    const extraFieldsCase = cases.find((c) => c.name.includes("Unexpected Extra Fields"));
    expect(extraFieldsCase).toBeDefined();
    if (extraFieldsCase && extraFieldsCase.body?.mode === "json") {
      const parsed = JSON.parse(extraFieldsCase.body.content);
      expect(parsed.__unexpected_extra_property__).toBeDefined();
      expect(parsed.isAdmin).toBe(true);
    }

    const typeMutationCase = cases.find((c) => c.name.includes("Type Mismatch Mutation"));
    expect(typeMutationCase).toBeDefined();
    expect(typeMutationCase?.mutationType).toBe("type_mutation");
  });

  it("generates removed_fields mutations for query params, path params, and auth headers", () => {
    const cases = generateTestCases(
      request({
        method: "GET",
        route: "/users/{id}",
        pathParams: [{ id: "p1", name: "id", value: "42" }],
        queryParams: [{ id: "q1", name: "sort", value: "asc", enabled: true, required: false, type: "string" }],
        headers: [{ id: "h1", name: "Authorization", value: "Bearer token", enabled: true }]
      }),
      { strategies: ["removed_fields"] }
    );

    expect(cases.some((c) => c.name.includes("Missing Query Param 'sort'"))).toBe(true);
    expect(cases.some((c) => c.name.includes("Empty Path Param 'id'"))).toBe(true);
    expect(cases.some((c) => c.name.includes("Missing Authorization Header"))).toBe(true);

    const missingSort = cases.find((c) => c.name.includes("Missing Query Param 'sort'"));
    expect(missingSort?.queryParams).toEqual([]);

    const emptyId = cases.find((c) => c.name.includes("Empty Path Param 'id'"));
    expect(emptyId?.pathParams?.[0].value).toBe("");
  });

  it("generates added_fields mutations for path traversal, SQL probes, and cookie tampering", () => {
    const cases = generateTestCases(
      request({
        method: "GET",
        route: "/items/{itemId}",
        pathParams: [{ id: "p1", name: "itemId", value: "100" }],
        queryParams: [{ id: "q1", name: "search", value: "shoes", enabled: true, required: false, type: "string" }],
        headers: [{ id: "h1", name: "Cookie", value: "session_id=valid_token", enabled: true }]
      }),
      { strategies: ["added_fields"] }
    );

    expect(cases.some((c) => c.name.includes("Path Param Non-Existent ID"))).toBe(true);
    expect(cases.some((c) => c.name.includes("Path Param Traversal Probe"))).toBe(true);
    expect(cases.some((c) => c.name.includes("Path Param SQL Probe"))).toBe(true);
    expect(cases.some((c) => c.name.includes("Injected Admin & Privilege Query Params"))).toBe(true);
    expect(cases.some((c) => c.name.includes("Tampered & Injected Cookie Header"))).toBe(true);
  });

  it("generates overflow_payload mutations for query params and path params", () => {
    const cases = generateTestCases(
      request({
        method: "GET",
        route: "/orders/{orderId}",
        pathParams: [{ id: "p1", name: "orderId", value: "99" }],
        queryParams: [{ id: "q1", name: "filter", value: "all", enabled: true, required: false, type: "string" }]
      }),
      { strategies: ["overflow_payload"] }
    );

    const queryOverflow = cases.find((c) => c.name.includes("Query Parameter Buffer Overflow"));
    expect(queryOverflow).toBeDefined();
    expect(queryOverflow?.queryParams?.[0].value.length).toBeGreaterThanOrEqual(2000);

    const pathOverflow = cases.find((c) => c.name.includes("Path Parameter Buffer Overflow"));
    expect(pathOverflow).toBeDefined();
    expect(pathOverflow?.pathParams?.[0].value.length).toBeGreaterThanOrEqual(500);
  });
});


