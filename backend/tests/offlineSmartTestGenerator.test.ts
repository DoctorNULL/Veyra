import { describe, expect, it } from "vitest";
import { OfflineSmartTestGenerator, detectFieldSemantic } from "../src/testing/offlineSmartTestGenerator.js";
import type { Request } from "../src/schemas/request.schema.js";

function makeTestRequest(bodyJson: Record<string, unknown>): Request {
  return {
    id: "req-1",
    categoryId: null,
    name: "Create User Profile",
    description: "",
    method: "POST",
    baseUrl: "https://api.example.com",
    route: "/users",
    headers: [{ id: "h1", name: "Authorization", value: "Bearer token", enabled: true }],
    queryParams: [{ id: "q1", name: "version", value: "v1", enabled: true, required: false, type: "string" }],
    pathParams: [],
    body: {
      mode: "json",
      content: JSON.stringify(bodyJson, null, 2)
    },
    validResponseExample: {
      expectedStatusCode: 201,
      expectedContentType: "application/json",
      body: JSON.stringify({ id: 123, status: "created" })
    },
    extractionRules: [],
    expectedResponseTimeMs: 500,
    computationalPower: "mid",
    destructiveness: "safe",
    verifyTls: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

describe("OfflineSmartTestGenerator", () => {
  it("detects field semantics accurately", () => {
    expect(detectFieldSemantic("user_email")).toBe("email");
    expect(detectFieldSemantic("account_password")).toBe("password");
    expect(detectFieldSemantic("phone_number")).toBe("phone");
    expect(detectFieldSemantic("order_uuid")).toBe("uuid");
    expect(detectFieldSemantic("user_id")).toBe("id");
    expect(detectFieldSemantic("age")).toBe("age");
    expect(detectFieldSemantic("total_price")).toBe("price");
    expect(detectFieldSemantic("items_count")).toBe("quantity");
  });

  it("generates valid baseline, minimum boundary, and maximum boundary test cases", () => {
    const request = makeTestRequest({
      name: "John Doe",
      email: "john@example.com",
      age: 30,
      active: true
    });

    const tests = OfflineSmartTestGenerator.generate(request, { includeInvalid: false });
    expect(tests.length).toBeGreaterThanOrEqual(3);

    const baseline = tests.find((t) => t.category === "valid_baseline");
    expect(baseline).toBeDefined();
    expect(baseline?.assertions.some((a) => a.type === "status_code_equals")).toBe(true);

    const minBoundary = tests.find((t) => t.tag === "Valid Minimums");
    expect(minBoundary).toBeDefined();
    expect(minBoundary?.body?.mode).toBe("json");

    const maxBoundary = tests.find((t) => t.tag === "Valid Maximums");
    expect(maxBoundary).toBeDefined();
  });

  it("generates comprehensive invalid test suites for missing fields, type mismatches, and semantic violations", () => {
    const request = makeTestRequest({
      username: "john_doe",
      email: "john@example.com",
      age: 25
    });

    const tests = OfflineSmartTestGenerator.generate(request, { includeValid: false });

    // Missing required fields
    expect(tests.some((t) => t.name.includes("Missing Field: 'username'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Missing Field: 'email'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Empty Payload '{}'"))).toBe(true);

    // Type mismatches
    expect(tests.some((t) => t.category === "type_mismatch")).toBe(true);
    expect(tests.some((t) => t.name.includes("Null Value: 'email'"))).toBe(true);

    // Numeric violations (Negative, Zero, Overflow)
    expect(tests.some((t) => t.name.includes("Negative Value: 'age'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Zero Value: 'age'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Number Overflow: 'age'"))).toBe(true);

    // Semantic Format (Malformed email, Empty string)
    expect(tests.some((t) => t.name.includes("Malformed Email: 'email'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Empty String: 'username'"))).toBe(true);

    // Security & Overflow
    expect(tests.some((t) => t.category === "security_auth")).toBe(true);
    expect(tests.some((t) => t.category === "overflow_payload")).toBe(true);
  });

  it("generates smart tests for path params, query params, headers, and cookies", () => {
    const request: Request = {
      id: "req-path-query",
      categoryId: null,
      name: "Get User Order",
      description: "",
      method: "GET",
      baseUrl: "https://api.example.com",
      route: "/users/{userId}/orders/{orderId}",
      headers: [
        { id: "h1", name: "Authorization", value: "Bearer secret_token", enabled: true },
        { id: "h2", name: "Cookie", value: "session_id=valid_session_123", enabled: true }
      ],
      queryParams: [
        { id: "q1", name: "page", value: "1", enabled: true, required: false, type: "number" },
        { id: "q2", name: "search", value: "laptop", enabled: true, required: false, type: "string" }
      ],
      pathParams: [
        { id: "p1", name: "userId", value: "42" },
        { id: "p2", name: "orderId", value: "999" }
      ],
      body: { mode: "none" },
      validResponseExample: {
        expectedStatusCode: 200,
        expectedContentType: "application/json",
        body: JSON.stringify({ orderId: 999, total: 100 })
      },
      extractionRules: [],
      expectedResponseTimeMs: 300,
      computationalPower: "low",
      destructiveness: "safe",
      verifyTls: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const tests = OfflineSmartTestGenerator.generate(request);

    // Path param tests
    expect(tests.some((t) => t.name.includes("Non-Existent Path ID: 'userId'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Negative Path Param: 'userId'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Path Traversal Probe: 'userId'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("SQL Injection Probe: Path 'userId'"))).toBe(true);

    // Query param tests
    expect(tests.some((t) => t.name.includes("Missing Query Param: 'page'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Negative Query Param: 'page'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("SQL Injection Probe: Query 'search'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("XSS Injection Probe: Query 'search'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Injected Admin Privilege Query Parameters"))).toBe(true);

    // Auth & Cookie tests
    expect(tests.some((t) => t.name.includes("Missing Authorization Header"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Invalid / Forged Bearer Token"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Tampered Session & Admin Cookie"))).toBe(true);
  });
});

