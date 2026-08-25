import { describe, expect, it } from "vitest";
import { resolveEffectiveVerifyTls } from "../src/services/tlsResolution.js";

describe("resolveEffectiveVerifyTls", () => {
  it("uses the project setting when nothing more specific is set", () => {
    expect(resolveEffectiveVerifyTls(true, null, null)).toBe(true);
    expect(resolveEffectiveVerifyTls(false, null, null)).toBe(false);
    expect(resolveEffectiveVerifyTls(false, undefined, undefined)).toBe(false);
  });

  it("an environment override beats the project setting", () => {
    expect(resolveEffectiveVerifyTls(true, false, null)).toBe(false);
    expect(resolveEffectiveVerifyTls(false, true, null)).toBe(true);
  });

  it("a request override beats both the environment and the project", () => {
    expect(resolveEffectiveVerifyTls(true, true, false)).toBe(false);
    expect(resolveEffectiveVerifyTls(false, false, true)).toBe(true);
  });

  it("a request override beats an environment override even when they agree with the project", () => {
    expect(resolveEffectiveVerifyTls(false, false, true)).toBe(true);
  });
});
