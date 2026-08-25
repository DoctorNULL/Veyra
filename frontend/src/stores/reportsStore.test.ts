import { beforeEach, describe, expect, it, vi } from "vitest";
import { useReportsStore } from "./reportsStore";
import { reportsApi } from "../services/reportsApi";
import type { ArchivedReportMeta } from "../models/report";

vi.mock("../services/reportsApi", () => ({
  reportsApi: { archive: vi.fn(), listArchived: vi.fn(), viewUrl: vi.fn(), archivedUrl: vi.fn() }
}));

const reportsMock = vi.mocked(reportsApi);

function meta(overrides: Partial<ArchivedReportMeta> = {}): ArchivedReportMeta {
  return {
    filename: "test-run-1-123.html",
    runType: "test",
    runId: "run-1",
    format: "html",
    size: 512,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  useReportsStore.setState({ archived: [], loading: false, archiving: false, error: null });
});

describe("loadArchived", () => {
  it("loads the archived report list", async () => {
    reportsMock.listArchived.mockResolvedValue([meta()]);

    await useReportsStore.getState().loadArchived("demo");

    expect(useReportsStore.getState().archived).toHaveLength(1);
  });

  it("surfaces a load failure without throwing", async () => {
    reportsMock.listArchived.mockRejectedValue(new Error("network down"));

    await useReportsStore.getState().loadArchived("demo");

    expect(useReportsStore.getState().error).toBe("network down");
  });
});

describe("archive", () => {
  it("archives a report then refreshes the list", async () => {
    reportsMock.archive.mockResolvedValue(meta());
    reportsMock.listArchived.mockResolvedValue([meta()]);

    await useReportsStore.getState().archive("demo", "test", "run-1", "html");

    expect(reportsMock.archive).toHaveBeenCalledWith("demo", "test", "run-1", "html");
    expect(useReportsStore.getState().archived).toHaveLength(1);
    expect(useReportsStore.getState().archiving).toBe(false);
  });

  it("surfaces a failure and rethrows", async () => {
    reportsMock.archive.mockRejectedValue(new Error("disk full"));

    await expect(useReportsStore.getState().archive("demo", "test", "run-1", "html")).rejects.toThrow("disk full");
    expect(useReportsStore.getState().error).toBe("disk full");
  });
});
