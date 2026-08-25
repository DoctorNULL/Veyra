import { describe, expect, it } from "vitest";
import { REDACTED, isSensitiveKey, maskSecret, redactSecrets } from "../src/utils/redactSecrets.js";

describe("isSensitiveKey", () => {
  it("recognises common credential key names", () => {
    const sensitive = [
      "password",
      "passphrase",
      "accessToken",
      "access_token",
      "refresh_token",
      "apiKey",
      "api_key",
      "API-KEY",
      "clientSecret",
      "Authorization",
      "privateKey",
      "sessionId",
      "cookie"
    ];
    for (const key of sensitive) {
      expect(isSensitiveKey(key), `expected ${key} to be sensitive`).toBe(true);
    }
  });

  it("leaves ordinary keys alone", () => {
    for (const key of ["name", "url", "method", "description", "timeout", "id"]) {
      expect(isSensitiveKey(key)).toBe(false);
    }
  });
});

describe("redactSecrets", () => {
  it("redacts credential values while preserving structure", () => {
    const input = {
      name: "Demo",
      auth: {
        username: "john",
        password: "hunter2",
        tokens: [{ name: "primary", accessToken: "abc123" }]
      }
    };

    const output = redactSecrets(input);

    expect(output.name).toBe("Demo");
    expect(output.auth.username).toBe("john");
    expect(output.auth.password).toBe(REDACTED);
    expect(output.auth.tokens[0].name).toBe("primary");
    expect(output.auth.tokens[0].accessToken).toBe(REDACTED);
  });

  it("redacts values nested under a sensitive key", () => {
    const output = redactSecrets({
      token: { value: "secret-value", expiresIn: 3600, label: "primary" }
    });

    // The credential itself is hidden, while the metadata identifying it
    // survives so the config can be reconstructed on import.
    expect(output.token.value).toBe(REDACTED);
    expect(output.token.expiresIn).toBe(3600);
    expect(output.token.label).toBe("primary");
  });

  it("redacts a bare list of secrets", () => {
    const output = redactSecrets({ tokens: ["abc123", "def456"] });

    expect(output.tokens).toEqual([REDACTED, REDACTED]);
  });

  it("redacts unrecognised fields inside a credential subtree", () => {
    const output = redactSecrets({
      auth: { accessToken: { value: "abc", someFutureField: "sensitive-by-default" } }
    });

    expect(output.auth.accessToken.value).toBe(REDACTED);
    expect(output.auth.accessToken.someFutureField).toBe(REDACTED);
  });

  it("does not mutate the original value", () => {
    const input = { password: "hunter2" };
    redactSecrets(input);
    expect(input.password).toBe("hunter2");
  });

  it("leaves null and empty values as they are", () => {
    const output = redactSecrets({ token: null, password: "" });
    expect(output.token).toBeNull();
    expect(output.password).toBe("");
  });
});

describe("maskSecret", () => {
  it("keeps a correlatable prefix and suffix for long values", () => {
    const masked = maskSecret("eyJhbGciOiJIUzI1NiJ9.payload.signature8F2");
    expect(masked).toBe("eyJhbGci...****...8F2");
    expect(masked).not.toContain("payload");
  });

  it("fully masks short values", () => {
    expect(maskSecret("short")).toBe("****");
  });
});
