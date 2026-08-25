import { describe, expect, it } from "vitest";
import { generate } from "../src/variables/randomValues.js";

describe("generate — integer", () => {
  it("respects min/max bounds", () => {
    for (let i = 0; i < 50; i += 1) {
      const value = Number(generate("integer", { min: 5, max: 10 }));
      expect(value).toBeGreaterThanOrEqual(5);
      expect(value).toBeLessThanOrEqual(10);
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  it("defaults to 1–1000 when unconfigured", () => {
    const value = Number(generate("integer", {}));
    expect(value).toBeGreaterThanOrEqual(1);
    expect(value).toBeLessThanOrEqual(1000);
  });
});

describe("generate — float", () => {
  it("respects bounds and decimal places", () => {
    for (let i = 0; i < 20; i += 1) {
      const raw = generate("float", { min: 0, max: 1, decimals: 3 });
      const value = Number(raw);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
      expect(raw.split(".")[1]?.length ?? 0).toBe(3);
    }
  });
});

describe("generate — string", () => {
  it("produces the requested length using only alphanumerics", () => {
    const value = generate("string", { length: 24 });
    expect(value).toHaveLength(24);
    expect(value).toMatch(/^[A-Za-z0-9]+$/);
  });

  it("defaults to length 10", () => {
    expect(generate("string", {})).toHaveLength(10);
  });
});

describe("generate — uuid", () => {
  it("produces a valid v4-shaped UUID", () => {
    expect(generate("uuid", {})).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
  });

  it("produces a different value each call", () => {
    expect(generate("uuid", {})).not.toBe(generate("uuid", {}));
  });
});

describe("generate — email/username", () => {
  it("produces a plausible email", () => {
    expect(generate("email", {})).toMatch(/^[a-z0-9]+@example\.com$/);
  });

  it("produces a plausible username", () => {
    expect(generate("username", {})).toMatch(/^user_[a-z0-9]+$/);
  });
});

describe("generate — boolean", () => {
  it("always produces 'true' or 'false'", () => {
    for (let i = 0; i < 20; i += 1) {
      expect(["true", "false"]).toContain(generate("boolean", {}));
    }
  });
});

describe("generate — date", () => {
  it("produces a valid ISO date string within the configured range", () => {
    const min = Date.parse("2020-01-01T00:00:00.000Z");
    const max = Date.parse("2020-01-02T00:00:00.000Z");
    const value = generate("date", { min, max });
    const timestamp = Date.parse(value);
    expect(timestamp).toBeGreaterThanOrEqual(min);
    expect(timestamp).toBeLessThanOrEqual(max);
  });

  it("defaults to somewhere in the last two years", () => {
    const timestamp = Date.parse(generate("date", {}));
    expect(timestamp).toBeLessThanOrEqual(Date.now());
    expect(timestamp).toBeGreaterThan(Date.now() - 3 * 365 * 24 * 60 * 60 * 1000);
  });
});

describe("generate — phone/ip", () => {
  it("produces a phone number in the expected shape", () => {
    expect(generate("phone", {})).toMatch(/^\+1-\d{3}-\d{3}-\d{4}$/);
  });

  it("produces a syntactically valid IPv4 address", () => {
    const ip = generate("ip", {});
    const octets = ip.split(".").map(Number);
    expect(octets).toHaveLength(4);
    for (const octet of octets) {
      expect(octet).toBeGreaterThanOrEqual(0);
      expect(octet).toBeLessThanOrEqual(255);
    }
  });
});
