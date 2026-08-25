import path from "node:path";
import { describe, expect, it } from "vitest";
import { isValidSlug, resolveChildDir, slugify, uniqueSlug } from "../src/utils/slug.js";
import { ValidationError } from "../src/utils/errors.js";

const BASE = path.resolve("/tmp/veyra-projects");

describe("slugify", () => {
  it("lowercases and hyphenates ordinary names", () => {
    expect(slugify("My First Project")).toBe("my-first-project");
    expect(slugify("Orders API v2")).toBe("orders-api-v2");
  });

  it("strips characters that carry filesystem meaning", () => {
    expect(slugify("../../etc/passwd")).toBe("etc-passwd");
    expect(slugify("C:\\Windows\\System32")).toBe("c-windows-system32");
    expect(slugify("project/../../escape")).toBe("project-escape");
    expect(slugify("null\u0000byte")).toBe("null-byte");
  });

  it("falls back for names with no usable characters", () => {
    expect(slugify("...")).toBe("project");
    expect(slugify("///")).toBe("project");
    expect(slugify("")).toBe("project");
  });

  it("avoids names Windows reserves for devices", () => {
    expect(slugify("CON")).toBe("con-project");
    expect(slugify("nul")).toBe("nul-project");
    expect(slugify("COM1")).toBe("com1-project");
  });

  it("produces slugs that pass validation", () => {
    const names = ["My First Project", "../../etc/passwd", "...", "CON", "Ünïcödé Nâme", "a".repeat(200)];
    for (const name of names) {
      expect(isValidSlug(slugify(name))).toBe(true);
    }
  });
});

describe("isValidSlug", () => {
  it("accepts well-formed slugs", () => {
    expect(isValidSlug("my-project")).toBe(true);
    expect(isValidSlug("api2")).toBe(true);
  });

  it("rejects traversal, separators and malformed shapes", () => {
    const bad = [
      "..",
      ".",
      "../escape",
      "a/b",
      "a\\b",
      "/absolute",
      "C:",
      "-leading",
      "trailing-",
      "double--hyphen",
      "Upper",
      "with space",
      "with.dot",
      "",
      "con",
      "a".repeat(65)
    ];
    for (const value of bad) {
      expect(isValidSlug(value), `expected ${JSON.stringify(value)} to be invalid`).toBe(false);
    }
  });
});

describe("resolveChildDir", () => {
  it("resolves a valid slug to a direct child of the base directory", () => {
    expect(resolveChildDir(BASE, "my-project")).toBe(path.join(BASE, "my-project"));
  });

  it("refuses to escape the base directory", () => {
    const attacks = ["..", "../outside", "../../etc", "a/b", "a\\b", "/etc/passwd", "C:\\Windows"];
    for (const attack of attacks) {
      expect(() => resolveChildDir(BASE, attack), `expected ${attack} to be rejected`).toThrow(
        ValidationError
      );
    }
  });

  it("never returns a path outside the base directory", () => {
    for (const candidate of ["my-project", "a1", "x-y-z"]) {
      const resolved = resolveChildDir(BASE, candidate);
      expect(resolved.startsWith(BASE + path.sep)).toBe(true);
    }
  });
});

describe("uniqueSlug", () => {
  it("returns the desired slug when free", () => {
    expect(uniqueSlug("orders", new Set())).toBe("orders");
  });

  it("appends an incrementing suffix on collision", () => {
    expect(uniqueSlug("orders", new Set(["orders"]))).toBe("orders-2");
    expect(uniqueSlug("orders", new Set(["orders", "orders-2"]))).toBe("orders-3");
  });

  it("keeps suffixed slugs within the length limit and valid", () => {
    const long = "a".repeat(64);
    const result = uniqueSlug(long, new Set([long]));
    expect(result.length).toBeLessThanOrEqual(64);
    expect(isValidSlug(result)).toBe(true);
  });
});
