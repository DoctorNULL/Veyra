import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStressConfigsStore } from "./stressConfigsStore";
import { stressConfigsApi } from "../services/stressConfigsApi";
import type { StressConfig } from "../models/stressTest";

vi.mock("../services/stressConfigsApi", () => ({
  stressConfigsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() }
}));

const stressConfigsMock = vi.mocked(stressConfigsApi);

function config(overrides: Partial<StressConfig> = {}): StressConfig {
  return {
    id: "cfg-1",
    requestId: "req-1",
    name: "Load test",
    pattern: { type: "constant", concurrency: 5, durationSec: 30 },
    alertRules: { maxErrorRatePercent: null, maxP99LatencyMs: null },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  useStressConfigsStore.setState({ projectSlug: null, stressConfigs: [], loading: false, error: null });
});

describe("load", () => {
  it("loads stress configs", async () => {
    stressConfigsMock.list.mockResolvedValue([config()]);

    await useStressConfigsStore.getState().load("demo");

    expect(useStressConfigsStore.getState().stressConfigs).toHaveLength(1);
  });

  it("surfaces a load failure without throwing", async () => {
    stressConfigsMock.list.mockRejectedValue(new Error("network down"));

    await useStressConfigsStore.getState().load("demo");

    expect(useStressConfigsStore.getState().error).toBe("network down");
  });
});

describe("createConfig", () => {
  it("creates and appends a config", async () => {
    useStressConfigsStore.setState({ projectSlug: "demo" });
    stressConfigsMock.create.mockResolvedValue(config());

    await useStressConfigsStore.getState().createConfig({
      requestId: "req-1",
      name: "Load test",
      pattern: { type: "constant", concurrency: 5, durationSec: 30 },
      alertRules: { maxErrorRatePercent: null, maxP99LatencyMs: null }
    });

    expect(useStressConfigsStore.getState().stressConfigs).toHaveLength(1);
  });
});

describe("saveConfig / deleteConfig", () => {
  it("replaces a config in place on save", async () => {
    useStressConfigsStore.setState({ projectSlug: "demo", stressConfigs: [config()] });
    stressConfigsMock.update.mockResolvedValue(config({ name: "Renamed" }));

    await useStressConfigsStore.getState().saveConfig("cfg-1", { name: "Renamed" });

    expect(useStressConfigsStore.getState().stressConfigs[0].name).toBe("Renamed");
  });

  it("removes a config on delete", async () => {
    useStressConfigsStore.setState({ projectSlug: "demo", stressConfigs: [config()] });
    stressConfigsMock.remove.mockResolvedValue(undefined);

    await useStressConfigsStore.getState().deleteConfig("cfg-1");

    expect(useStressConfigsStore.getState().stressConfigs).toEqual([]);
  });
});
