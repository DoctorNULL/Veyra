import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { TestCaseEditor } from "../components/TestCaseEditor";
import { AutoGenerateModal } from "../components/AutoGenerateModal";
import { OfflineTestGeneratorModal } from "../components/OfflineTestGeneratorModal";
import { Button } from "../components/Button";
import { MethodBadge } from "../components/MethodBadge";
import { useActiveProject } from "../stores/projectStore";
import { useRequestsStore } from "../stores/requestsStore";
import { useTestCasesStore } from "../stores/testCasesStore";
import { toast } from "../stores/toastStore";
import { emptyManualTestCase, type TestCaseDraft } from "../models/testCase";
import { type RequestDefinition } from "../models/request";

export function TestCasesPage() {
  const activeProject = useActiveProject();
  const {
    testCases,
    loading,
    error,
    load,
    createManual,
    createBatch,
    generateForRequest,
    saveTestCase,
    deleteTestCase,
    clearTestCases
  } = useTestCasesStore();
  const { requests, categories, load: loadRequests } = useRequestsStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Auto-generate modal state
  const [autoGenOpen, setAutoGenOpen] = useState(false);
  const [autoGenCategory, setAutoGenCategory] = useState<string | null>(null);
  const [autoGenSelectedIds, setAutoGenSelectedIds] = useState<string[]>([]);
  const [smartGenRequest, setSmartGenRequest] = useState<RequestDefinition | null>(null);

  useEffect(() => {
    if (activeProject) {
      void load(activeProject.slug);
      void loadRequests(activeProject.slug);
    }
  }, [activeProject?.slug, load, loadRequests]);

  useEffect(() => {
    if (!selectedId && testCases.length > 0) {
      setSelectedId(testCases[0].id);
    }
  }, [testCases, selectedId]);

  if (!activeProject) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <p className="font-medium">No project open</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Open a project to manage test cases.</p>
        <Link
          to="/projects"
          className="mt-4 inline-block rounded-md bg-veyra-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-veyra-700"
        >
          Go to Projects
        </Link>
      </div>
    );
  }

  if (!loading && requests.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <p className="font-medium">No requests yet</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Create a request on the Requests page before defining test cases for it.
        </p>
      </div>
    );
  }

  const handleGenerate = async (requestId: string) => {
    try {
      const created = await generateForRequest(requestId);
      if (created.length === 0) {
        toast.error("That request has no valid response example to generate from");
        return;
      }
      setSelectedId(created[0].id);
      toast.success(`Generated ${created.length} test case${created.length === 1 ? "" : "s"}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate test cases");
    }
  };

  const handleBatchGenerate = async (drafts: TestCaseDraft[]) => {
    try {
      const created = await createBatch(drafts);
      if (created.length > 0) {
        setSelectedId(created[0].id);
        toast.success(`Created ${created.length} test case${created.length === 1 ? "" : "s"} across ${new Set(drafts.map((d) => d.requestId)).size} requests`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate test cases");
    }
  };

  const handleCreateManual = async (requestId: string) => {
    const name = window.prompt("Test case name");
    if (!name?.trim()) return;
    try {
      const created = await createManual({ ...emptyManualTestCase(requestId), name: name.trim() });
      setSelectedId(created.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create test case");
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}"?`)) return;
    try {
      await deleteTestCase(id);
      if (selectedId === id) setSelectedId(null);
      toast.success(`Deleted "${name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete test case");
    }
  };

  const handleClearAll = async () => {
    if (testCases.length === 0) return;
    if (!window.confirm(`Delete all ${testCases.length} test cases in this project?`)) return;
    try {
      const count = await clearTestCases();
      setSelectedId(null);
      toast.success(`Cleared all ${count} test cases`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not clear test cases");
    }
  };

  const handleClearCategory = async (categoryId: string, categoryName: string, count: number) => {
    if (!window.confirm(`Delete all ${count} test cases in "${categoryName}"?`)) return;
    try {
      await clearTestCases({ categoryId });
      const targetReqIds = new Set(
        categoryId === "uncategorized"
          ? requests.filter((r) => !r.categoryId).map((r) => r.id)
          : requests.filter((r) => r.categoryId === categoryId).map((r) => r.id)
      );
      if (selected && targetReqIds.has(selected.requestId)) {
        setSelectedId(null);
      }
      toast.success(`Cleared ${count} test cases in "${categoryName}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not clear test cases");
    }
  };

  const handleClearRequest = async (requestId: string, requestName: string, count: number) => {
    if (!window.confirm(`Delete all ${count} test cases for "${requestName}"?`)) return;
    try {
      await clearTestCases({ requestId });
      if (selected && selected.requestId === requestId) {
        setSelectedId(null);
      }
      toast.success(`Cleared ${count} test cases for "${requestName}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not clear test cases");
    }
  };

  const openAutoGenAll = () => {
    setAutoGenCategory(null);
    setAutoGenSelectedIds([]);
    setAutoGenOpen(true);
  };

  const openAutoGenForCategory = (categoryId: string) => {
    setAutoGenCategory(categoryId);
    setAutoGenSelectedIds([]);
    setAutoGenOpen(true);
  };

  const openAutoGenForRequest = (requestId: string) => {
    setAutoGenCategory(null);
    setAutoGenSelectedIds([requestId]);
    setAutoGenOpen(true);
  };

  const selected = testCases.find((t) => t.id === selectedId) ?? null;

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Test Cases</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Generate test cases from response examples or batch-create test suites for all requests in your project.
          </p>
        </div>
        <div className="flex gap-2">
          {testCases.length > 0 && (
            <Button
              variant="danger"
              onClick={handleClearAll}
              title="Clear all test cases in the project"
            >
              Clear All Tests
            </Button>
          )}
          <Button variant="primary" onClick={openAutoGenAll}>
            ⚡ Auto-Generate Tests
          </Button>
        </div>
      </header>

      {error && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {error}
        </div>
      )}

      <div className="flex gap-6">
        <div className="w-80 shrink-0 space-y-4">
          {/* Group requests by category in sidebar */}
          {categories.map((category) => {
            const categoryRequests = requests.filter((r) => r.categoryId === category.id);
            if (categoryRequests.length === 0) return null;

            const categoryReqIds = new Set(categoryRequests.map((r) => r.id));
            const categoryTestCasesCount = testCases.filter((t) => categoryReqIds.has(t.requestId)).length;

            return (
              <div key={category.id} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {category.name} ({categoryRequests.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openAutoGenForCategory(category.id)}
                      className="text-[11px] font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                    >
                      Auto-Generate
                    </button>
                    {categoryTestCasesCount > 0 && (
                      <button
                        type="button"
                        onClick={() => handleClearCategory(category.id, category.name, categoryTestCasesCount)}
                        className="text-[11px] font-medium text-red-600 hover:underline dark:text-red-400"
                        title={`Clear all test cases in ${category.name}`}
                      >
                        Clear All
                      </button>
                    )}
                  </div>
                </div>

                {categoryRequests.map((request) => (
                  <RequestTestCasesCard
                    key={request.id}
                    request={request}
                    testCases={testCases.filter((t) => t.requestId === request.id)}
                    selectedId={selectedId}
                    onSelect={setSelectedId}
                    onGenerate={handleGenerate}
                    onAutoGenModal={() => openAutoGenForRequest(request.id)}
                    onSmartGen={() => setSmartGenRequest(request)}
                    onCreateManual={handleCreateManual}
                    onClear={handleClearRequest}
                  />
                ))}
              </div>
            );
          })}

          {/* Uncategorized requests */}
          {(() => {
            const uncategorized = requests.filter((r) => !r.categoryId);
            if (uncategorized.length === 0 && categories.length > 0) return null;

            const uncategorizedReqIds = new Set(uncategorized.map((r) => r.id));
            const uncategorizedTestCasesCount = testCases.filter((t) => uncategorizedReqIds.has(t.requestId)).length;

            return (
              <div className="space-y-2">
                {categories.length > 0 && (
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Uncategorized ({uncategorized.length})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openAutoGenForCategory("uncategorized")}
                        className="text-[11px] font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                      >
                        Auto-Generate
                      </button>
                      {uncategorizedTestCasesCount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleClearCategory("uncategorized", "Uncategorized", uncategorizedTestCasesCount)}
                          className="text-[11px] font-medium text-red-600 hover:underline dark:text-red-400"
                          title="Clear all test cases in Uncategorized"
                        >
                          Clear All
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {uncategorized.map((request) => (
                  <RequestTestCasesCard
                    key={request.id}
                    request={request}
                    testCases={testCases.filter((t) => t.requestId === request.id)}
                    selectedId={selectedId}
                    onSelect={setSelectedId}
                    onGenerate={handleGenerate}
                    onAutoGenModal={() => openAutoGenForRequest(request.id)}
                    onSmartGen={() => setSmartGenRequest(request)}
                    onCreateManual={handleCreateManual}
                    onClear={handleClearRequest}
                  />
                ))}
              </div>
            );
          })()}
        </div>

        <div className="flex-1">
          {!selected ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-800">
              <p className="font-medium text-slate-700 dark:text-slate-300">Select a test case to edit it</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Or click <strong className="font-semibold text-veyra-600 dark:text-veyra-400">Auto-Generate Tests</strong> above to generate test suites automatically.
              </p>
            </div>
          ) : (
            <TestCaseEditor
              key={selected.id}
              testCase={selected}
              onSave={saveTestCase}
              onDelete={(id) => handleDelete(id, selected.name)}
            />
          )}
        </div>
      </div>

      <AutoGenerateModal
        open={autoGenOpen}
        onClose={() => setAutoGenOpen(false)}
        requests={requests}
        categories={categories}
        initialCategoryId={autoGenCategory}
        initialSelectedRequestIds={autoGenSelectedIds}
        onGenerate={handleBatchGenerate}
      />

      <OfflineTestGeneratorModal
        open={smartGenRequest !== null}
        request={smartGenRequest}
        onClose={() => setSmartGenRequest(null)}
        onAddTests={async (drafts) => {
          await handleBatchGenerate(drafts);
          setSmartGenRequest(null);
        }}
      />
    </div>
  );
}

function RequestTestCasesCard({
  request,
  testCases,
  selectedId,
  onSelect,
  onGenerate,
  onAutoGenModal,
  onSmartGen,
  onCreateManual,
  onClear
}: {
  request: RequestDefinition;
  testCases: Array<{ id: string; name: string; source: string; enabled: boolean }>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onGenerate: (requestId: string) => void;
  onAutoGenModal: () => void;
  onSmartGen: () => void;
  onCreateManual: (requestId: string) => void;
  onClear: (requestId: string, requestName: string, count: number) => void;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <div className="flex items-center justify-between gap-1.5 border-b border-slate-100 px-3 py-2 dark:border-slate-800">
        <div className="flex min-w-0 items-center gap-1.5">
          <MethodBadge method={request.method as never} />
          <span className="truncate text-xs font-semibold">{request.name}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onSmartGen}
            className="text-[11px] font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
            title="Rule-based offline smart test generation"
          >
            ⚡ Smart
          </button>
          {request.validResponseExample ? (
            <button
              type="button"
              onClick={() => onGenerate(request.id)}
              className="text-[11px] font-medium text-veyra-600 hover:underline dark:text-veyra-400"
              title="Generate from valid response example"
            >
              Generate
            </button>
          ) : (
            <button
              type="button"
              onClick={onAutoGenModal}
              className="text-[11px] font-medium text-veyra-600 hover:underline dark:text-veyra-400"
              title="Auto-generate test suite"
            >
              Auto
            </button>
          )}
          <button
            type="button"
            onClick={() => onCreateManual(request.id)}
            className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            + New
          </button>
          {testCases.length > 0 && (
            <button
              type="button"
              onClick={() => onClear(request.id, request.name, testCases.length)}
              className="text-[11px] font-medium text-red-600 hover:underline dark:text-red-400"
              title={`Clear all tests for ${request.name}`}
            >
              Clear
            </button>
          )}
        </div>
      </div>
      {testCases.length === 0 ? (
        <p className="px-3 py-2 text-xs text-slate-400 dark:text-slate-500">No test cases</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-900">
          {testCases.map((testCase) => (
            <li key={testCase.id}>
              <button
                type="button"
                onClick={() => onSelect(testCase.id)}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs ${
                  selectedId === testCase.id
                    ? "bg-veyra-50 font-medium text-veyra-700 dark:bg-veyra-600/20 dark:text-veyra-300"
                    : "hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-300"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    testCase.enabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                />
                <span className="flex-1 truncate">{testCase.name}</span>
                {testCase.source === "generated" && (
                  <span className="shrink-0 rounded bg-slate-100 px-1 py-0.5 text-[10px] text-slate-400 dark:bg-slate-800">
                    gen
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

