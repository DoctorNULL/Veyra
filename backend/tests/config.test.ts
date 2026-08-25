import { describe, expect, it } from "vitest";
import { applyPortEnvOverrides, mergeConfigs, parseDotEnv } from "../src/config/loadConfig.js";
import { configSchema } from "../src/config/schema.js";

describe("parseDotEnv", () => {
  it("parses KEY=VALUE lines, ignoring blanks and comments", () => {
    const parsed = parseDotEnv(
      [
        "# a comment",
        "",
        "VEYRA_BACKEND_PORT=4310",
        'VEYRA_FRONTEND_PORT="5310"',
        "VEYRA_MOCK_PORT='4320'",
        "MALFORMED_LINE_NO_EQUALS"
      ].join("\n")
    );

    expect(parsed).toEqual({
      VEYRA_BACKEND_PORT: "4310",
      VEYRA_FRONTEND_PORT: "5310",
      VEYRA_MOCK_PORT: "4320"
    });
  });
});

describe("mergeConfigs", () => {
  it("lets local override default, section by section", () => {
    const defaults = {
      backend: { port: 4310, host: "127.0.0.1", logLevel: "info" },
      frontend: { port: 5310 },
      mockServer: { port: 4320 },
      security: { verifyTlsDefault: true },
      storage: { projectsDir: "projects", reportsDir: "reports", logsDir: "logs", databaseFile: "data/veyra.db" }
    };
    const local = { backend: { port: 9999 } };

    const merged = mergeConfigs(defaults, local);

    expect(merged).toEqual({
      backend: { port: 9999, host: "127.0.0.1", logLevel: "info" },
      frontend: { port: 5310 },
      mockServer: { port: 4320 },
      security: { verifyTlsDefault: true },
      storage: defaults.storage
    });
  });
});

describe("applyPortEnvOverrides", () => {
  const merged = {
    backend: { port: 4310, host: "127.0.0.1", logLevel: "info" },
    frontend: { port: 5310 },
    mockServer: { port: 4320 },
    storage: { projectsDir: "projects", reportsDir: "reports", logsDir: "logs", databaseFile: "data/veyra.db" }
  };

  it("overrides only the ports named by an env var", () => {
    const result = applyPortEnvOverrides(merged, { VEYRA_BACKEND_PORT: "8080" });

    expect((result.backend as { port: number }).port).toBe(8080);
    expect((result.frontend as { port: number }).port).toBe(5310);
    expect((result.mockServer as { port: number }).port).toBe(4320);
  });

  it("overrides all three when all three are set", () => {
    const result = applyPortEnvOverrides(merged, {
      VEYRA_BACKEND_PORT: "8080",
      VEYRA_FRONTEND_PORT: "4200",
      VEYRA_MOCK_PORT: "9090"
    });

    expect((result.backend as { port: number }).port).toBe(8080);
    expect((result.frontend as { port: number }).port).toBe(4200);
    expect((result.mockServer as { port: number }).port).toBe(9090);
  });

  it("ignores an unset or empty env var, keeping the merged value", () => {
    const result = applyPortEnvOverrides(merged, { VEYRA_BACKEND_PORT: "" });

    expect((result.backend as { port: number }).port).toBe(4310);
  });

  it("rejects a non-integer port", () => {
    expect(() => applyPortEnvOverrides(merged, { VEYRA_BACKEND_PORT: "not-a-port" })).toThrow(
      /Invalid VEYRA_BACKEND_PORT/
    );
  });

  it("rejects a zero or negative port", () => {
    expect(() => applyPortEnvOverrides(merged, { VEYRA_MOCK_PORT: "-1" })).toThrow(/Invalid VEYRA_MOCK_PORT/);
  });
});

describe("configSchema", () => {
  it("requires mockServer.port as a positive integer", () => {
    const valid = {
      backend: { port: 4310, host: "127.0.0.1", logLevel: "info" },
      frontend: { port: 5310 },
      mockServer: { port: 4320 },
      security: { verifyTlsDefault: true },
      storage: { projectsDir: "projects", reportsDir: "reports", logsDir: "logs", databaseFile: "data/veyra.db" }
    };
    expect(() => configSchema.parse(valid)).not.toThrow();

    const invalid = { ...valid, mockServer: { port: -1 } };
    expect(() => configSchema.parse(invalid)).toThrow();
  });
});
