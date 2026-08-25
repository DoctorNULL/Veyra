import { describe, expect, it } from "vitest";
import { generateOfflineSmartTests, detectFieldSemantic } from "./offlineTestGenerator";
import type { RequestDefinition } from "../models/request";

function makeRequest(bodyJson: Record<string, unknown>): RequestDefinition {
  return {
    id: "req-f-1",
    categoryId: null,
    name: "Register Account",
    description: "Account registration endpoint",
    method: "POST",
    baseUrl: "https://api.example.com",
    route: "/register",
    headers: [],
    queryParams: [],
    pathParams: [],
    body: {
      mode: "json",
      content: JSON.stringify(bodyJson, null, 2)
    },
    validResponseExample: {
      expectedStatusCode: 201,
      expectedContentType: "application/json",
      body: JSON.stringify({ success: true })
    },
    extractionRules: [],
    expectedResponseTimeMs: 400,
    computationalPower: "mid",
    destructiveness: "safe",
    verifyTls: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

describe("frontend offlineTestGenerator", () => {
  it("detects semantic field keys correctly", () => {
    expect(detectFieldSemantic("email")).toBe("email");
    expect(detectFieldSemantic("user_password")).toBe("password");
    expect(detectFieldSemantic("phone_number")).toBe("phone");
    expect(detectFieldSemantic("product_price")).toBe("price");
    expect(detectFieldSemantic("is_admin")).toBe("booleanFlag");
  });

  it("generates deterministic test suites with expected status categories and assertions", () => {
    const request = makeRequest({
      email: "jane@test.org",
      password: "secret_password_123",
      age: 28
    });

    const tests = generateOfflineSmartTests(request);
    expect(tests.length).toBeGreaterThanOrEqual(10);

    // Baseline test
    const baseline = tests.find((t) => t.category === "valid_baseline");
    expect(baseline).toBeDefined();
    expect(baseline?.expectedStatusCategory).toBe("2xx");

    // Missing field test
    const missingEmail = tests.find((t) => t.name.includes("Missing Field: 'email'"));
    expect(missingEmail).toBeDefined();
    expect(missingEmail?.expectedStatusCategory).toBe("4xx");

    // Buffer overflow
    const overflow = tests.find((t) => t.category === "overflow_payload");
    expect(overflow).toBeDefined();
    expect(overflow?.mutationType).toBe("overflow_payload");
  });

  it("generates smart tests for path params, query params, and cookies", () => {
    const request: RequestDefinition = {
      id: "req-params",
      categoryId: null,
      name: "Get Account",
      description: "",
      method: "GET",
      baseUrl: "https://api.example.com",
      route: "/accounts/{accountId}",
      headers: [{ id: "h1", name: "Authorization", value: "Bearer 12345", enabled: true }],
      queryParams: [{ id: "q1", name: "limit", value: "20", enabled: true, required: false, type: "number" }],
      pathParams: [{ id: "p1", name: "accountId", value: "50" }],
      body: { mode: "none" },
      validResponseExample: null,
      extractionRules: [],
      expectedResponseTimeMs: 250,
      computationalPower: "low",
      destructiveness: "safe",
      verifyTls: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const tests = generateOfflineSmartTests(request);

    expect(tests.some((t) => t.name.includes("Empty Path Param: 'accountId'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Negative Path Param: 'accountId'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Path Traversal Probe: 'accountId'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Missing Query Param: 'limit'"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Injected Admin Query Parameters"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Missing Authorization Header"))).toBe(true);
    expect(tests.some((t) => t.name.includes("Injected Privilege Cookie Probe"))).toBe(true);
  });
});

