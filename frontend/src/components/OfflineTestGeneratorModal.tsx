import { useState, useMemo } from "react";
import { Modal } from "./Modal";
import { Button } from "./Button";
import { MethodBadge } from "./MethodBadge";
import {
  generateOfflineSmartTests,
  CATEGORY_LABELS,
  type SmartGeneratedTestCase,
  type SmartTestCategory
} from "../services/offlineTestGenerator";
import type { RequestDefinition } from "../models/request";

interface OfflineTestGeneratorModalProps {
  open: boolean;
  request: RequestDefinition | null;
  onClose: () => void;
  onAddTests: (tests: SmartGeneratedTestCase[]) => Promise<void>;
}

const CATEGORY_COLORS: Record<SmartTestCategory, { bg: string; text: string; border: string; dot: string }> = {
  valid_baseline: {
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
    text: "text-emerald-700 dark:text-emerald-300",
    border: "border-emerald-200 dark:border-emerald-800/60",
    dot: "bg-emerald-500"
  },
  valid_boundary: {
    bg: "bg-teal-50 dark:bg-teal-950/40",
    text: "text-teal-700 dark:text-teal-300",
    border: "border-teal-200 dark:border-teal-800/60",
    dot: "bg-teal-500"
  },
  missing_fields: {
    bg: "bg-amber-50 dark:bg-amber-950/40",
    text: "text-amber-700 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-800/60",
    dot: "bg-amber-500"
  },
  type_mismatch: {
    bg: "bg-purple-50 dark:bg-purple-950/40",
    text: "text-purple-700 dark:text-purple-300",
    border: "border-purple-200 dark:border-purple-800/60",
    dot: "bg-purple-500"
  },
  boundary_numbers: {
    bg: "bg-sky-50 dark:bg-sky-950/40",
    text: "text-sky-700 dark:text-sky-300",
    border: "border-sky-200 dark:border-sky-800/60",
    dot: "bg-sky-500"
  },
  semantic_format: {
    bg: "bg-indigo-50 dark:bg-indigo-950/40",
    text: "text-indigo-700 dark:text-indigo-300",
    border: "border-indigo-200 dark:border-indigo-800/60",
    dot: "bg-indigo-500"
  },
  security_auth: {
    bg: "bg-rose-50 dark:bg-rose-950/40",
    text: "text-rose-700 dark:text-rose-300",
    border: "border-rose-200 dark:border-rose-800/60",
    dot: "bg-rose-500"
  },
  headers_protocol: {
    bg: "bg-blue-50 dark:bg-blue-950/40",
    text: "text-blue-700 dark:text-blue-300",
    border: "border-blue-200 dark:border-blue-800/60",
    dot: "bg-blue-500"
  },
  overflow_payload: {
    bg: "bg-orange-50 dark:bg-orange-950/40",
    text: "text-orange-700 dark:text-orange-300",
    border: "border-orange-200 dark:border-orange-800/60",
    dot: "bg-orange-500"
  }
};

export function OfflineTestGeneratorModal({
  open,
  request,
  onClose,
  onAddTests
}: OfflineTestGeneratorModalProps) {
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [inspectIndex, setInspectIndex] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [copiedPayload, setCopiedPayload] = useState(false);

  // Generate tests whenever request changes
  const generatedTests = useMemo(() => {
    if (!request) return [];
    const tests = generateOfflineSmartTests(request);
    // Select all by default
    setSelectedIndices(new Set(tests.map((_, i) => i)));
    setInspectIndex(tests.length > 0 ? 0 : null);
    return tests;
  }, [request]);

  const categoriesCount = useMemo(() => {
    const counts: Record<string, number> = { all: generatedTests.length };
    for (const t of generatedTests) {
      counts[t.category] = (counts[t.category] || 0) + 1;
    }
    return counts;
  }, [generatedTests]);

  const filteredTests = useMemo(() => {
    return generatedTests
      .map((t, idx) => ({ test: t, originalIndex: idx }))
      .filter(({ test }) => {
        const matchesCategory = activeCategoryFilter === "all" || test.category === activeCategoryFilter;
        if (!matchesCategory) return false;
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          test.name.toLowerCase().includes(q) ||
          test.tag.toLowerCase().includes(q) ||
          (test.mutationDescription && test.mutationDescription.toLowerCase().includes(q)) ||
          test.description.toLowerCase().includes(q)
        );
      });
  }, [generatedTests, activeCategoryFilter, searchQuery]);

  const selectedCount = selectedIndices.size;
  const inspectedTest = inspectIndex !== null && generatedTests[inspectIndex] ? generatedTests[inspectIndex] : null;

  const handleToggleSelect = (index: number) => {
    const next = new Set(selectedIndices);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    setSelectedIndices(next);
  };

  const handleSelectAll = () => {
    setSelectedIndices(new Set(generatedTests.map((_, i) => i)));
  };

  const handleDeselectAll = () => {
    setSelectedIndices(new Set());
  };

  const handleSelectValidOnly = () => {
    const validIndices = new Set<number>();
    generatedTests.forEach((t, i) => {
      if (t.category === "valid_baseline" || t.category === "valid_boundary") {
        validIndices.add(i);
      }
    });
    setSelectedIndices(validIndices);
  };

  const handleSelectInvalidOnly = () => {
    const invalidIndices = new Set<number>();
    generatedTests.forEach((t, i) => {
      if (t.category !== "valid_baseline" && t.category !== "valid_boundary") {
        invalidIndices.add(i);
      }
    });
    setSelectedIndices(invalidIndices);
  };

  const handleAddSelected = async () => {
    const testsToAdd = generatedTests.filter((_, i) => selectedIndices.has(i));
    if (testsToAdd.length === 0) return;
    setAdding(true);
    try {
      await onAddTests(testsToAdd);
      onClose();
    } finally {
      setAdding(false);
    }
  };

  const handleAddAll = async () => {
    if (generatedTests.length === 0) return;
    setAdding(true);
    try {
      await onAddTests(generatedTests);
      onClose();
    } finally {
      setAdding(false);
    }
  };

  const handleCopyPayload = (content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedPayload(true);
    setTimeout(() => setCopiedPayload(false), 1800);
  };

  if (!request) return null;

  return (
    <Modal
      open={open}
      maxWidthClass="max-w-6xl"
      title="⚡ Offline Smart Test Generation (Rule-Based)"
      onClose={onClose}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-veyra-100 text-xs font-bold text-veyra-700 dark:bg-veyra-950 dark:text-veyra-300">
              {selectedCount}
            </span>
            <span>
              <strong className="font-semibold text-slate-900 dark:text-slate-100">{selectedCount}</strong> of{" "}
              {generatedTests.length} tests selected
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <Button variant="secondary" onClick={onClose} disabled={adding}>
              Discard
            </Button>
            <Button
              variant="secondary"
              onClick={handleAddAll}
              disabled={adding || generatedTests.length === 0}
            >
              Add All ({generatedTests.length})
            </Button>
            <Button
              variant="primary"
              onClick={handleAddSelected}
              disabled={adding || selectedCount === 0}
              className="bg-veyra-600 hover:bg-veyra-700 text-white shadow-md shadow-veyra-500/20 font-medium px-4 py-2"
            >
              {adding ? "Saving Tests..." : `Add Selected (${selectedCount})`}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Request Banner & Offline Rules Badge */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800/80 dark:bg-slate-900/50 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <MethodBadge method={request.method} />
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100 text-sm truncate">
                <span>{request.name}</span>
                <span className="text-xs font-mono font-normal text-slate-400 dark:text-slate-500 truncate">
                  {request.baseUrl}
                  <span className="text-slate-700 dark:text-slate-300 font-medium">{request.route}</span>
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1">
                  <svg className="h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Expected SLA: <strong className="font-semibold text-slate-700 dark:text-slate-300">{request.expectedResponseTimeMs}ms</strong>
                </span>
                <span>&bull;</span>
                <span>Payload: <strong className="font-medium text-slate-700 dark:text-slate-300">{request.body.mode.toUpperCase()}</strong></span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-50/80 px-3 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 shadow-sm shrink-0">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>100% Offline &bull; Deterministic Semantic Rules</span>
          </div>
        </div>

        {/* Filter Controls & Search */}
        <div className="space-y-2.5 rounded-xl border border-slate-200/60 bg-slate-50/40 p-3 dark:border-slate-800/60 dark:bg-slate-900/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <svg
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder="Filter test cases by name, field or tag..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-8 text-xs text-slate-800 placeholder-slate-400 outline-none transition focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Bulk Select Action Buttons */}
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={handleSelectAll}
                className="rounded-md px-2.5 py-1 font-medium text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
              >
                Select All
              </button>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <button
                type="button"
                onClick={handleDeselectAll}
                className="rounded-md px-2.5 py-1 font-medium text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
              >
                Deselect All
              </button>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <button
                type="button"
                onClick={handleSelectValidOnly}
                className="rounded-md px-2.5 py-1 font-medium text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-950/40 transition-colors"
              >
                Valid (2XX) Only
              </button>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <button
                type="button"
                onClick={handleSelectInvalidOnly}
                className="rounded-md px-2.5 py-1 font-medium text-amber-600 hover:bg-amber-50 hover:text-amber-700 dark:text-amber-400 dark:hover:bg-amber-950/40 transition-colors"
              >
                Negative (4XX) Only
              </button>
            </div>
          </div>

          {/* Category Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setActiveCategoryFilter("all")}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                activeCategoryFilter === "all"
                  ? "bg-veyra-600 text-white shadow-sm shadow-veyra-500/20 ring-2 ring-veyra-500/20"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-900"
              }`}
            >
              <span>All Categories</span>
              <span className={`rounded-full px-1.5 py-0.2 text-[10px] ${activeCategoryFilter === "all" ? "bg-white/20 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"}`}>
                {categoriesCount["all"] || 0}
              </span>
            </button>

            {Object.entries(CATEGORY_LABELS).map(([catKey, label]) => {
              const count = categoriesCount[catKey] || 0;
              if (count === 0) return null;
              const isActive = activeCategoryFilter === catKey;
              const style = CATEGORY_COLORS[catKey as SmartTestCategory] || {
                bg: "bg-slate-100 dark:bg-slate-800",
                text: "text-slate-700 dark:text-slate-300",
                border: "border-slate-300 dark:border-slate-700",
                dot: "bg-slate-400"
              };

              return (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => setActiveCategoryFilter(catKey)}
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all ${
                    isActive
                      ? "bg-veyra-600 text-white shadow-sm shadow-veyra-500/20 ring-2 ring-veyra-500/20"
                      : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-white" : style.dot}`} />
                  <span>{label}</span>
                  <span className={`rounded-full px-1.5 text-[10px] ${isActive ? "bg-white/20 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Master-Detail Split Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 min-h-[460px] h-[520px]">
          {/* Left Column: Test Cases List */}
          <div className="lg:col-span-7 flex flex-col rounded-xl border border-slate-200 bg-slate-50/50 p-2 dark:border-slate-800 dark:bg-slate-900/30 overflow-hidden">
            <div className="flex items-center justify-between px-2.5 py-2 border-b border-slate-200/70 dark:border-slate-800/70 text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
              <span>Test Case ({filteredTests.length})</span>
              <span>Category / Tag</span>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-1.5 space-y-1.5">
              {filteredTests.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 text-center text-xs text-slate-400">
                  <svg className="h-8 w-8 mb-2 text-slate-300 dark:text-slate-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span>No test cases match the current filter or search term.</span>
                </div>
              ) : (
                filteredTests.map(({ test, originalIndex }) => {
                  const isChecked = selectedIndices.has(originalIndex);
                  const isInspected = inspectIndex === originalIndex;
                  const catStyle = CATEGORY_COLORS[test.category];

                  return (
                    <div
                      key={originalIndex}
                      onClick={() => setInspectIndex(originalIndex)}
                      className={`group relative flex cursor-pointer items-center justify-between rounded-xl border p-3 transition-all ${
                        isInspected
                          ? "border-veyra-500 bg-white shadow-md shadow-veyra-500/5 ring-1 ring-veyra-500/30 dark:border-veyra-500 dark:bg-slate-900"
                          : isChecked
                          ? "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800/80 dark:bg-slate-900/80 dark:hover:border-slate-700"
                          : "border-slate-200/60 bg-white/60 opacity-60 hover:opacity-100 dark:border-slate-800/40 dark:bg-slate-900/40"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-3">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            e.stopPropagation();
                            handleToggleSelect(originalIndex);
                          }}
                          className="h-4 w-4 rounded border-slate-300 accent-veyra-600 focus:ring-veyra-500 cursor-pointer shrink-0"
                        />

                        {/* Status Category Badge */}
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wide border ${
                            test.expectedStatusCategory === "2xx"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60"
                              : test.expectedStatusCategory === "4xx"
                              ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60"
                              : "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/60"
                          }`}
                        >
                          {test.expectedStatusCategory.toUpperCase()}
                        </span>

                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-veyra-600 dark:group-hover:text-veyra-400 transition-colors truncate">
                            {test.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {test.mutationDescription || test.description}
                          </div>
                        </div>
                      </div>

                      {/* Right Tag / Badge */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                            catStyle
                              ? `${catStyle.bg} ${catStyle.text} ${catStyle.border}`
                              : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
                          }`}
                        >
                          {test.tag}
                        </span>

                        {isInspected && (
                          <span className="text-veyra-500 dark:text-veyra-400 font-bold text-xs pl-0.5">
                            &rsaquo;
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Deep Test Inspector Pane */}
          <div className="lg:col-span-5 flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            {inspectedTest ? (
              <div className="flex-1 flex flex-col space-y-4 overflow-y-auto custom-scrollbar pr-1">
                {/* Header Information */}
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        CATEGORY_COLORS[inspectedTest.category]
                          ? `${CATEGORY_COLORS[inspectedTest.category].bg} ${CATEGORY_COLORS[inspectedTest.category].text} ${CATEGORY_COLORS[inspectedTest.category].border}`
                          : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          CATEGORY_COLORS[inspectedTest.category]?.dot || "bg-slate-400"
                        }`}
                      />
                      {CATEGORY_LABELS[inspectedTest.category] || inspectedTest.category}
                    </span>

                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        inspectedTest.expectedStatusCategory === "2xx"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60"
                          : inspectedTest.expectedStatusCategory === "4xx"
                          ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60"
                          : "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/60"
                      }`}
                    >
                      Expected Status: {inspectedTest.expectedStatusCategory.toUpperCase()}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {inspectedTest.name}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {inspectedTest.description}
                  </p>
                </div>

                {/* Request Body / Mutation Inspection */}
                {inspectedTest.body && inspectedTest.body.mode === "json" && inspectedTest.body.content && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                        </svg>
                        <span>Dispatched Request Body (JSON)</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (inspectedTest.body && inspectedTest.body.mode === "json") {
                            handleCopyPayload(inspectedTest.body.content);
                          }
                        }}
                        className="rounded px-2 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
                      >
                        {copiedPayload ? "✓ Copied!" : "Copy Payload"}
                      </button>
                    </div>
                    <pre className="max-h-48 overflow-auto custom-scrollbar rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-emerald-400 border border-slate-800 shadow-inner">
                      {inspectedTest.body.content}
                    </pre>
                  </div>
                )}

                {/* Path Params Inspection */}
                {inspectedTest.pathParams && inspectedTest.pathParams.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101" />
                      </svg>
                      <span>Overridden Path Parameters ({inspectedTest.pathParams.length})</span>
                    </div>
                    <div className="space-y-1 rounded-xl bg-slate-950 p-2.5 text-[11px] font-mono border border-slate-800">
                      {inspectedTest.pathParams.map((p, i) => (
                        <div key={i} className="flex items-center justify-between border-b border-slate-800/60 pb-1 last:border-0 last:pb-0">
                          <span className="text-slate-300 font-semibold">{p.name}:</span>
                          <span className="text-cyan-400 truncate max-w-[220px]">{p.value || <span className="text-slate-500 italic">(empty)</span>}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Query Params Inspection */}
                {inspectedTest.queryParams && inspectedTest.queryParams.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                      </svg>
                      <span>Overridden Query Parameters ({inspectedTest.queryParams.length})</span>
                    </div>
                    <div className="space-y-1 rounded-xl bg-slate-950 p-2.5 text-[11px] font-mono border border-slate-800">
                      {inspectedTest.queryParams.map((q, i) => (
                        <div key={i} className="flex items-center justify-between border-b border-slate-800/60 pb-1 last:border-0 last:pb-0">
                          <span className="text-slate-300 font-semibold">{q.name}:</span>
                          <span className="text-amber-400 truncate max-w-[220px]">{q.value || <span className="text-slate-500 italic">(empty)</span>}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Headers & Cookies Inspection */}
                {inspectedTest.headers && inspectedTest.headers.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                      <span>Overridden Headers & Cookies ({inspectedTest.headers.length})</span>
                    </div>
                    <div className="space-y-1 rounded-xl bg-slate-950 p-2.5 text-[11px] font-mono border border-slate-800">
                      {inspectedTest.headers.map((h, i) => (
                        <div key={i} className="flex items-center justify-between border-b border-slate-800/60 pb-1 last:border-0 last:pb-0">
                          <span className="text-slate-300 font-semibold">{h.name}:</span>
                          <span className="text-emerald-400 truncate max-w-[220px]">{h.value || <span className="text-slate-500 italic">(empty)</span>}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Configured Assertions */}
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    <svg className="h-3.5 w-3.5 text-veyra-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span>Configured Assertions ({inspectedTest.assertions.length})</span>
                  </div>

                  <div className="space-y-2">
                    {inspectedTest.assertions.map((a, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/60 transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <span className="shrink-0 rounded bg-veyra-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-veyra-800 dark:bg-veyra-950 dark:text-veyra-300">
                            {a.type.replace(/_/g, " ")}
                          </span>
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {a.type === "status_code_equals"
                              ? `Assert HTTP Status = ${a.expectedStatusCode}`
                              : a.type === "response_time_under"
                              ? `Assert Latency < ${a.maxMs}ms`
                              : a.type === "header_contains"
                              ? `Assert Header '${a.headerName}' contains '${a.expectedSubstring}'`
                              : a.type === "body_json_schema"
                              ? "Assert JSON Schema Conformity"
                              : a.type}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="m-auto flex flex-col items-center justify-center text-center p-6 text-slate-400">
                <svg className="h-10 w-10 mb-2 text-slate-300 dark:text-slate-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
                </svg>
                <span className="text-xs">Select any test case on the left to inspect its payload, rules, and assertions.</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
