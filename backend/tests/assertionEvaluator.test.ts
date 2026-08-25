import { describe, expect, it } from "vitest";
import { evaluate } from "../src/testing/assertionEvaluator.js";
import type { Assertion } from "../src/schemas/testCase.schema.js";
import type { ExecuteResult } from "../src/models/execute.model.js";

function okResult(overrides: Partial<ExecuteResult["response"]> = {}, timingMs = 42): ExecuteResult {
  return {
    ok: true,
    request: { method: "GET", url: "http://example.test/ok", headers: {} },
    timingMs,
    response: {
      statusCode: 200,
      statusText: "OK",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ id: 1, name: "widget" }),
      bodySize: 20,
      ...overrides
    }
  };
}

function failedResult(): ExecuteResult {
  return {
    ok: false,
    request: { method: "GET", url: "http://example.test/fail", headers: {} },
    error: { type: "connection", message: "connect ECONNREFUSED" }
  };
}

function assertion(partial: Assertion): Assertion {
  return partial;
}

describe("evaluate — no response", () => {
  it("fails every assertion type uniformly when the request never completed", () => {
    const outcome = evaluate(assertion({ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }), failedResult());
    expect(outcome.passed).toBe(false);
    expect(outcome.message).toBe("connect ECONNREFUSED");
  });
});

describe("evaluate — status_code_equals", () => {
  it("passes on a match", () => {
    const outcome = evaluate(assertion({ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }), okResult());
    expect(outcome.passed).toBe(true);
  });

  it("fails on a mismatch", () => {
    const outcome = evaluate(assertion({ id: "a1", type: "status_code_equals", expectedStatusCode: 404 }), okResult());
    expect(outcome.passed).toBe(false);
    expect(outcome.message).toContain("404");
  });
});

describe("evaluate — header_equals / header_contains", () => {
  it("looks up header names case-insensitively", () => {
    const outcome = evaluate(
      assertion({ id: "a1", type: "header_equals", headerName: "Content-Type", expectedValue: "application/json; charset=utf-8", caseSensitive: false }),
      okResult()
    );
    expect(outcome.passed).toBe(true);
  });

  it("fails when the header is missing", () => {
    const outcome = evaluate(
      assertion({ id: "a1", type: "header_equals", headerName: "X-Missing", expectedValue: "x", caseSensitive: false }),
      okResult()
    );
    expect(outcome.passed).toBe(false);
    expect(outcome.message).toContain("not present");
  });

  it("header_contains passes on a substring match", () => {
    const outcome = evaluate(
      assertion({ id: "a1", type: "header_contains", headerName: "content-type", expectedSubstring: "json", caseSensitive: false }),
      okResult()
    );
    expect(outcome.passed).toBe(true);
  });

  it("honors caseSensitive for the value comparison", () => {
    const outcome = evaluate(
      assertion({ id: "a1", type: "header_contains", headerName: "content-type", expectedSubstring: "JSON", caseSensitive: true }),
      okResult()
    );
    expect(outcome.passed).toBe(false);
  });
});

describe("evaluate — body_matches_regex", () => {
  it("passes when the body matches", () => {
    const outcome = evaluate(assertion({ id: "a1", type: "body_matches_regex", pattern: '"name":"widget"', flags: "" }), okResult());
    expect(outcome.passed).toBe(true);
  });

  it("fails on an invalid regex without throwing", () => {
    const outcome = evaluate(assertion({ id: "a1", type: "body_matches_regex", pattern: "(unclosed", flags: "" }), okResult());
    expect(outcome.passed).toBe(false);
    expect(outcome.message).toContain("Invalid regex");
  });
});

describe("evaluate — body_jsonpath_equals / body_jsonpath_matches", () => {
  it("passes on an exact value match", () => {
    const outcome = evaluate(assertion({ id: "a1", type: "body_jsonpath_equals", jsonPath: "$.name", expectedValue: "widget" }), okResult());
    expect(outcome.passed).toBe(true);
  });

  it("fails gracefully against a non-JSON body", () => {
    const outcome = evaluate(
      assertion({ id: "a1", type: "body_jsonpath_equals", jsonPath: "$.name", expectedValue: "widget" }),
      okResult({ headers: { "content-type": "text/plain" }, body: "not json" })
    );
    expect(outcome.passed).toBe(false);
    expect(outcome.message).toBe("Response body is not valid JSON");
  });

  it("body_jsonpath_matches passes on a regex match against the resolved value", () => {
    const outcome = evaluate(
      assertion({ id: "a1", type: "body_jsonpath_matches", jsonPath: "$.name", pattern: "^wid", flags: "" }),
      okResult()
    );
    expect(outcome.passed).toBe(true);
  });

  it("reports no-match rather than throwing when the path resolves nothing", () => {
    const outcome = evaluate(assertion({ id: "a1", type: "body_jsonpath_equals", jsonPath: "$.missing", expectedValue: "x" }), okResult());
    expect(outcome.passed).toBe(false);
    expect(outcome.message).toBe("No match found");
  });
});

describe("evaluate — body_json_schema", () => {
  const schema = {
    type: "object",
    properties: { id: { type: "integer" }, name: { type: "string" } },
    required: ["id", "name"]
  };

  it("passes when the body matches the schema", () => {
    const outcome = evaluate(assertion({ id: "a1", type: "body_json_schema", schema }), okResult());
    expect(outcome.passed).toBe(true);
  });

  it("fails with a detail message when the body violates the schema", () => {
    const outcome = evaluate(
      assertion({ id: "a1", type: "body_json_schema", schema }),
      okResult({ body: JSON.stringify({ id: "not-a-number", name: 42 }) })
    );
    expect(outcome.passed).toBe(false);
    expect(outcome.message).toContain("Body does not match schema");
  });

  it("fails gracefully against a non-JSON body", () => {
    const outcome = evaluate(
      assertion({ id: "a1", type: "body_json_schema", schema }),
      okResult({ headers: { "content-type": "text/plain" }, body: "not json" })
    );
    expect(outcome.passed).toBe(false);
    expect(outcome.message).toBe("Response body is not valid JSON");
  });
});

describe("evaluate — response_time_under", () => {
  it("passes when under the threshold", () => {
    const outcome = evaluate(assertion({ id: "a1", type: "response_time_under", maxMs: 100 }), okResult({}, 50));
    expect(outcome.passed).toBe(true);
  });

  it("fails when over the threshold", () => {
    const outcome = evaluate(assertion({ id: "a1", type: "response_time_under", maxMs: 100 }), okResult({}, 500));
    expect(outcome.passed).toBe(false);
    expect(outcome.message).toContain("500ms");
  });
});
