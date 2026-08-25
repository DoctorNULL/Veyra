import { create } from "zustand";
import { testCasesApi } from "../services/testCasesApi";
import type { TestCase, TestCaseDraft } from "../models/testCase";

interface TestCasesState {
  projectSlug: string | null;
  testCases: TestCase[];
  loading: boolean;
  error: string | null;

  load: (projectSlug: string) => Promise<void>;
  createManual: (input: TestCaseDraft) => Promise<TestCase>;
  createBatch: (inputs: TestCaseDraft[]) => Promise<TestCase[]>;
  generateForRequest: (requestId: string) => Promise<TestCase[]>;
  saveTestCase: (id: string, patch: Partial<TestCaseDraft>) => Promise<void>;
  deleteTestCase: (id: string) => Promise<void>;
  clearTestCases: (filter?: { requestId?: string; categoryId?: string }) => Promise<number>;
}

export const useTestCasesStore = create<TestCasesState>((set, get) => ({
  projectSlug: null,
  testCases: [],
  loading: false,
  error: null,

  load: async (projectSlug) => {
    set({ loading: true, error: null, projectSlug });
    try {
      const testCases = await testCasesApi.list(projectSlug);
      set({ testCases, loading: false });
    } catch (error) {
      set({ loading: false, error: error instanceof Error ? error.message : "Failed to load test cases" });
    }
  },

  createManual: async (input) => {
    const { projectSlug, testCases } = get();
    if (!projectSlug) throw new Error("No active project");
    const created = await testCasesApi.create(projectSlug, input);
    set({ testCases: [...testCases, created] });
    return created;
  },

  createBatch: async (inputs) => {
    const { projectSlug, testCases } = get();
    if (!projectSlug) throw new Error("No active project");
    const createdList: TestCase[] = [];
    for (const input of inputs) {
      const created = await testCasesApi.create(projectSlug, input);
      createdList.push(created);
    }
    set({ testCases: [...testCases, ...createdList] });
    return createdList;
  },

  generateForRequest: async (requestId) => {
    const { projectSlug, testCases } = get();
    if (!projectSlug) throw new Error("No active project");
    const created = await testCasesApi.generate(projectSlug, requestId);
    set({ testCases: [...testCases, ...created] });
    return created;
  },

  saveTestCase: async (id, patch) => {
    const { projectSlug, testCases } = get();
    if (!projectSlug) throw new Error("No active project");
    const updated = await testCasesApi.update(projectSlug, id, patch);
    set({ testCases: testCases.map((t) => (t.id === id ? updated : t)) });
  },

  deleteTestCase: async (id) => {
    const { projectSlug, testCases } = get();
    if (!projectSlug) throw new Error("No active project");
    await testCasesApi.remove(projectSlug, id);
    set({ testCases: testCases.filter((t) => t.id !== id) });
  },

  clearTestCases: async (filter) => {
    const { projectSlug } = get();
    if (!projectSlug) throw new Error("No active project");
    const result = await testCasesApi.clear(projectSlug, filter);
    if (filter?.requestId) {
      set((state) => ({
        testCases: state.testCases.filter((t) => t.requestId !== filter.requestId)
      }));
    } else if (filter?.categoryId) {
      const updated = await testCasesApi.list(projectSlug);
      set({ testCases: updated });
    } else {
      set({ testCases: [] });
    }
    return result?.deletedCount ?? 0;
  }
}));

