import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildBody,
  buildUrl,
  hasHeader,
  InvalidUrlError,
  mergeHeaders,
  substitutePathParams
} from "../src/services/requestBuilder.service.js";
import type { ExecuteRequestInput } from "../src/models/execute.model.js";

function header(name: string, value: string, enabled = true) {
  return { id: crypto.randomUUID(), name, value, enabled };
}

function queryParam(name: string, value: string, enabled = true) {
  return { id: crypto.randomUUID(), name, value, enabled };
}

function pathParam(name: string, value: string) {
  return { id: crypto.randomUUID(), name, value };
}

describe("substitutePathParams", () => {
  it("replaces a matching placeholder", () => {
    expect(substitutePathParams("/users/{id}", [pathParam("id", "123")])).toBe("/users/123");
  });

  it("replaces multiple placeholders", () => {
    const params = [pathParam("userId", "1"), pathParam("orderId", "2")];
    expect(substitutePathParams("/users/{userId}/orders/{orderId}", params)).toBe("/users/1/orders/2");
  });

  it("leaves an unresolved placeholder literal instead of throwing", () => {
    expect(substitutePathParams("/users/{id}", [])).toBe("/users/{id}");
  });

  it("URL-encodes substituted values", () => {
    expect(substitutePathParams("/search/{term}", [pathParam("term", "a b/c")])).toBe("/search/a%20b%2Fc");
  });

  it("leaves a route with no placeholders untouched", () => {
    expect(substitutePathParams("/users", [pathParam("id", "123")])).toBe("/users");
  });
});

describe("buildUrl", () => {
  it("joins base URL and route with exactly one slash", () => {
    expect(buildUrl("https://api.example.com", "/users", [], [])).toBe("https://api.example.com/users");
    expect(buildUrl("https://api.example.com/", "/users", [], [])).toBe("https://api.example.com/users");
    expect(buildUrl("https://api.example.com", "users", [], [])).toBe("https://api.example.com/users");
  });

  it("substitutes path params before joining", () => {
    expect(buildUrl("https://api.example.com", "/users/{id}", [pathParam("id", "42")], [])).toBe(
      "https://api.example.com/users/42"
    );
  });

  it("appends only enabled query params", () => {
    const params = [queryParam("page", "1"), queryParam("limit", "10", false)];
    expect(buildUrl("https://api.example.com", "/users", [], params)).toBe(
      "https://api.example.com/users?page=1"
    );
  });

  it("throws InvalidUrlError for an unparseable URL", () => {
    expect(() => buildUrl("not a url", "/users", [], [])).toThrow(InvalidUrlError);
    expect(() => buildUrl("", "", [], [])).toThrow(InvalidUrlError);
  });

  it("rejects non-http(s) schemes", () => {
    expect(() => buildUrl("file:///etc/passwd", "", [], [])).toThrow(InvalidUrlError);
    expect(() => buildUrl("javascript:alert(1)", "", [], [])).toThrow(InvalidUrlError);
  });
});

describe("mergeHeaders", () => {
  it("includes headers from both sources", () => {
    const merged = mergeHeaders([header("X-Default", "d")], [header("X-Custom", "c")]);
    expect(merged).toEqual({ "X-Default": "d", "X-Custom": "c" });
  });

  it("lets a request header override a default header of the same name, case-insensitively", () => {
    const merged = mergeHeaders([header("Content-Type", "text/plain")], [header("content-type", "application/json")]);
    expect(merged).toEqual({ "content-type": "application/json" });
  });

  it("drops disabled headers from either source", () => {
    const merged = mergeHeaders([header("X-Default", "d", false)], [header("X-Custom", "c", false)]);
    expect(merged).toEqual({});
  });
});

describe("hasHeader", () => {
  it("matches case-insensitively", () => {
    expect(hasHeader({ "Content-Type": "application/json" }, "content-type")).toBe(true);
    expect(hasHeader({ "Content-Type": "application/json" }, "accept")).toBe(false);
  });
});

describe("buildBody", () => {
  it("returns undefined data for mode none", () => {
    expect(buildBody({ mode: "none" })).toEqual({ data: undefined });
  });

  it("passes json content through as raw text with the json content type", () => {
    const result = buildBody({ mode: "json", content: '{"a":1}' });
    expect(result.data).toBe('{"a":1}');
    expect(result.contentType).toBe("application/json");
  });

  it("does not fail on invalid JSON text — it is passed through as-is", () => {
    const result = buildBody({ mode: "json", content: "{not valid" });
    expect(result.data).toBe("{not valid");
  });

  it("builds URLSearchParams from enabled form fields only", () => {
    const body: ExecuteRequestInput["body"] = {
      mode: "form-urlencoded",
      fields: [
        { id: "1", name: "a", value: "1", enabled: true },
        { id: "2", name: "b", value: "2", enabled: false }
      ]
    };
    const result = buildBody(body);
    expect(result.data).toBeInstanceOf(URLSearchParams);
    expect((result.data as URLSearchParams).toString()).toBe("a=1");
    expect(result.contentType).toBe("application/x-www-form-urlencoded");
  });

  it("builds FormData from enabled multipart fields and leaves content type unset", () => {
    const body: ExecuteRequestInput["body"] = {
      mode: "multipart",
      fields: [{ id: "1", name: "file", value: "content", enabled: true }]
    };
    const result = buildBody(body);
    expect(result.data).toBeInstanceOf(FormData);
    expect(result.contentType).toBeUndefined();
  });

  it("uses raw content and its declared content type", () => {
    const result = buildBody({ mode: "raw", content: "<a/>", contentType: "application/xml" });
    expect(result.data).toBe("<a/>");
    expect(result.contentType).toBe("application/xml");
  });
});
