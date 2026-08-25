import { beforeEach, describe, expect, it, vi } from "vitest";
import { useTestCasesStore } from "./testCasesStore";
import { testCasesApi } from "../services/testCasesApi";
import type { TestCase } from "../models/testCase";

vi.mock("../services/testCasesApi", () => ({
  testCasesApi: { list: vi.fn(), create: vi.fn(), generate: vi.fn(), update: vi.fn(), remove: vi.fn(), clear: vi.fn() }
}));

const testCasesMock = vi.mocked(testCasesApi);

function testCase(overrides: Partial<TestCase> = {}): TestCase {
  return {
    id: "tc-1",
    requestId: "req-1",
    name: "Status is 200",
    description: "",
    source: "manual",
    enabled: true,
    assertions: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  useTestCasesStore.setState({ projectSlug: null, testCases: [], loading: false, error: null });
});

describe("load", () => {
  it("loads test cases", async () => {
    testCasesMock.list.mockResolvedValue([testCase()]);

    await useTestCasesStore.getState().load("demo");

    expect(useTestCasesStore.getState().testCases).toHaveLength(1);
  });

  it("surfaces a load failure without throwing", async () => {
    testCasesMock.list.mockRejectedValue(new Error("network down"));

    await useTestCasesStore.getState().load("demo");

    expect(useTestCasesStore.getState().error).toBe("network down");
  });
});

describe("createManual", () => {
  it("creates and appends a test case", async () => {
    useTestCasesStore.setState({ projectSlug: "demo" });
    testCasesMock.create.mockResolvedValue(testCase());

    await useTestCasesStore.getState().createManual({
      requestId: "req-1",
      name: "Status is 200",
      description: "",
      source: "manual",
      enabled: true,
      assertions: []
    });

    expect(useTestCasesStore.getState().testCases).toHaveLength(1);
  });
});

describe("createBatch", () => {
  it("creates and appends multiple test cases", async () => {
    useTestCasesStore.setState({ projectSlug: "demo" });
    testCasesMock.create
      .mockResolvedValueOnce(testCase({ id: "tc-1" }))
      .mockResolvedValueOnce(testCase({ id: "tc-2" }));

    const created = await useTestCasesStore.getState().createBatch([
      { requestId: "req-1", name: "Test 1", description: "", source: "generated", enabled: true, assertions: [] },
      { requestId: "req-1", name: "Test 2", description: "", source: "generated", enabled: true, assertions: [] }
    ]);

    expect(created).toHaveLength(2);
    expect(useTestCasesStore.getState().testCases).toHaveLength(2);
  });
});

describe("generateForRequest", () => {
  it("appends every generated test case", async () => {
    useTestCasesStore.setState({ projectSlug: "demo" });
    testCasesMock.generate.mockResolvedValue([testCase({ id: "tc-1" }), testCase({ id: "tc-2" })]);

    const created = await useTestCasesStore.getState().generateForRequest("req-1");

    expect(created).toHaveLength(2);
    expect(useTestCasesStore.getState().testCases).toHaveLength(2);
  });
});

describe("saveTestCase / deleteTestCase", () => {
  it("replaces a test case in place on save", async () => {
    useTestCasesStore.setState({ projectSlug: "demo", testCases: [testCase()] });
    testCasesMock.update.mockResolvedValue(testCase({ enabled: false }));

    await useTestCasesStore.getState().saveTestCase("tc-1", { enabled: false });

    expect(useTestCasesStore.getState().testCases[0].enabled).toBe(false);
  });

  it("removes a test case on delete", async () => {
    useTestCasesStore.setState({ projectSlug: "demo", testCases: [testCase()] });
    testCasesMock.remove.mockResolvedValue(undefined);

    await useTestCasesStore.getState().deleteTestCase("tc-1");

    expect(useTestCasesStore.getState().testCases).toEqual([]);
  });
});

describe("clearTestCases", () => {
  it("clears all test cases when no filter provided", async () => {
    useTestCasesStore.setState({ projectSlug: "demo", testCases: [testCase({ id: "tc-1" }), testCase({ id: "tc-2" })] });
    testCasesMock.clear.mockResolvedValue({ deletedCount: 2 });

    const count = await useTestCasesStore.getState().clearTestCases();

    expect(count).toBe(2);
    expect(testCasesMock.clear).toHaveBeenCalledWith("demo", undefined);
    expect(useTestCasesStore.getState().testCases).toEqual([]);
  });

  it("clears test cases by requestId", async () => {
    useTestCasesStore.setState({
      projectSlug: "demo",
      testCases: [testCase({ id: "tc-1", requestId: "req-1" }), testCase({ id: "tc-2", requestId: "req-2" })]
    });
    testCasesMock.clear.mockResolvedValue({ deletedCount: 1 });

    const count = await useTestCasesStore.getState().clearTestCases({ requestId: "req-1" });

    expect(count).toBe(1);
    expect(testCasesMock.clear).toHaveBeenCalledWith("demo", { requestId: "req-1" });
    expect(useTestCasesStore.getState().testCases).toHaveLength(1);
    expect(useTestCasesStore.getState().testCases[0].id).toBe("tc-2");
  });

  it("clears test cases by categoryId", async () => {
    useTestCasesStore.setState({
      projectSlug: "demo",
      testCases: [testCase({ id: "tc-1", requestId: "req-1" }), testCase({ id: "tc-2", requestId: "req-2" })]
    });
    testCasesMock.clear.mockResolvedValue({ deletedCount: 1 });
    testCasesMock.list.mockResolvedValue([testCase({ id: "tc-2", requestId: "req-2" })]);

    const count = await useTestCasesStore.getState().clearTestCases({ categoryId: "cat-1" });

    expect(count).toBe(1);
    expect(testCasesMock.clear).toHaveBeenCalledWith("demo", { categoryId: "cat-1" });
    expect(testCasesMock.list).toHaveBeenCalledWith("demo");
    expect(useTestCasesStore.getState().testCases).toHaveLength(1);
  });
});

