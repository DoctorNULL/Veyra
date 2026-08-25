import { describe, expect, it } from "vitest";
import { extract } from "../src/variables/extraction.js";
import type { ExtractionRule } from "../src/schemas/request.schema.js";

function rule(variableName: string, jsonPath: string): ExtractionRule {
  return { id: `rule-${variableName}`, variableName, jsonPath };
}

describe("extract", () => {
  it("returns nothing when there are no rules", () => {
    expect(extract("{}", [])).toEqual([]);
  });

  it("extracts a top-level field", () => {
    const outcomes = extract('{"access_token":"abc123"}', [rule("ACCESS_TOKEN", "$.access_token")]);
    expect(outcomes).toEqual([{ variableName: "ACCESS_TOKEN", jsonPath: "$.access_token", value: "abc123" }]);
  });

  it("extracts a deeply nested field", () => {
    const body = JSON.stringify({ data: { user: { id: 55 } } });
    const outcomes = extract(body, [rule("USER_ID", "$.data.user.id")]);
    expect(outcomes).toEqual([{ variableName: "USER_ID", jsonPath: "$.data.user.id", value: "55" }]);
  });

  it("evaluates multiple rules against the same body", () => {
    const body = JSON.stringify({ access_token: "abc", refresh_token: "def" });
    const outcomes = extract(body, [rule("ACCESS", "$.access_token"), rule("REFRESH", "$.refresh_token")]);
    expect(outcomes).toEqual([
      { variableName: "ACCESS", jsonPath: "$.access_token", value: "abc" },
      { variableName: "REFRESH", jsonPath: "$.refresh_token", value: "def" }
    ]);
  });

  it("reports an error, not a throw, when the body is not JSON", () => {
    const outcomes = extract("not json at all", [rule("X", "$.x")]);
    expect(outcomes).toEqual([{ variableName: "X", jsonPath: "$.x", error: expect.any(String) }]);
  });

  it("reports an error when the path matches nothing", () => {
    const outcomes = extract("{}", [rule("MISSING", "$.does.not.exist")]);
    expect(outcomes[0].error).toBeDefined();
    expect(outcomes[0].value).toBeUndefined();
  });

  it("reports an error rather than a stringified object when the match is an object", () => {
    const outcomes = extract(JSON.stringify({ user: { id: 1 } }), [rule("USER", "$.user")]);
    expect(outcomes[0].error).toBeDefined();
  });

  it("reports an error for a malformed JSONPath expression", () => {
    const outcomes = extract("{}", [rule("BAD", "$[[[")]);
    expect(outcomes[0].error).toBeDefined();
  });

  it("handles numeric and boolean matches by stringifying them", () => {
    const outcomes = extract(JSON.stringify({ count: 5, active: true }), [
      rule("COUNT", "$.count"),
      rule("ACTIVE", "$.active")
    ]);
    expect(outcomes[0].value).toBe("5");
    expect(outcomes[1].value).toBe("true");
  });

  it("keeps evaluating remaining rules after one fails", () => {
    const outcomes = extract(JSON.stringify({ ok: "yes" }), [rule("MISSING", "$.nope"), rule("OK", "$.ok")]);
    expect(outcomes[0].error).toBeDefined();
    expect(outcomes[1].value).toBe("yes");
  });
});
