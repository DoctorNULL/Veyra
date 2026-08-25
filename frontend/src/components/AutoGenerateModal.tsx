import { useState, useMemo } from "react";
import { Modal } from "./Modal";
import { Button } from "./Button";
import { MethodBadge } from "./MethodBadge";
import type { RequestDefinition, Category, RequestBody } from "../models/request";
import type { TestCaseDraft, Assertion, MutationType } from "../models/testCase";
import { makeLocalAssertionId } from "../models/testCase";

export type { TestCaseDraft };

interface AutoGenerateModalProps {
  open: boolean;
  onClose: () => void;
  requests: RequestDefinition[];
  categories: Category[];
  initialCategoryId?: string | null;
  initialSelectedRequestIds?: string[];
  onGenerate: (testCases: TestCaseDraft[]) => Promise<void>;
}

type ScopeType = "all" | "category" | "selected";

interface StrategyOption {
  id: "baseline" | "removed_fields" | "added_fields" | "overflow_payload";
  name: string;
  badge: string;
  description: string;
  defaultChecked: boolean;
}

const STRATEGY_OPTIONS: StrategyOption[] = [
  {
    id: "baseline",
    name: "Baseline & SLA",
    badge: "🌟 Happy Path",
    description: "Status code 200 OK, latency SLA, Content-Type, and JSON schema validation.",
    defaultChecked: true
  },
  {
    id: "removed_fields",
    name: "Removed Fields",
    badge: "🗑️ Missing Data",
    description: "Omits top-level payload fields one-by-one and sends empty payloads to test validation.",
    defaultChecked: true
  },
  {
    id: "added_fields",
    name: "Added & Extra Fields",
    badge: "➕ Unexpected & Types",
    description: "Injects unexpected properties, type mismatches, and injection probe characters.",
    defaultChecked: true
  },
  {
    id: "overflow_payload",
    name: "Buffer & Boundary Overflow",
    badge: "💥 Stress & Overflow",
    description: "Sends 10KB string buffers, MAX_SAFE_INTEGER boundaries, and deep object nesting.",
    defaultChecked: true
  }
];

function tryParseJson(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export function AutoGenerateModal({
  open,
  onClose,
  requests,
  categories,
  initialCategoryId,
  initialSelectedRequestIds,
  onGenerate
}: AutoGenerateModalProps) {
  const [scope, setScope] = useState<ScopeType>(
    initialSelectedRequestIds && initialSelectedRequestIds.length > 0
      ? "selected"
      : initialCategoryId
        ? "category"
        : "all"
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    initialCategoryId ?? (categories[0]?.id || "uncategorized")
  );
  const [selectedRequestIds, setSelectedRequestIds] = useState<Set<string>>(
    new Set(initialSelectedRequestIds || requests.map((r) => r.id))
  );

  const [selectedStrategies, setSelectedStrategies] = useState<Set<string>>(
    new Set(["baseline", "removed_fields", "added_fields", "overflow_payload"])
  );
  const [generating, setGenerating] = useState<boolean>(false);

  // Filter requests according to the selected scope
  const targetRequests = useMemo(() => {
    if (scope === "all") {
      return requests;
    }
    if (scope === "category") {
      if (selectedCategoryId === "uncategorized") {
        return requests.filter((r) => !r.categoryId);
      }
      return requests.filter((r) => r.categoryId === selectedCategoryId);
    }
    return requests.filter((r) => selectedRequestIds.has(r.id));
  }, [scope, requests, selectedCategoryId, selectedRequestIds]);

  const toggleStrategy = (strategyId: string) => {
    setSelectedStrategies((prev) => {
      const next = new Set(prev);
      if (next.has(strategyId)) {
        if (next.size > 1) {
          next.delete(strategyId);
        }
      } else {
        next.add(strategyId);
      }
      return next;
    });
  };

  const toggleRequestSelection = (id: string) => {
    setSelectedRequestIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectAll = () => {
    setSelectedRequestIds(new Set(requests.map((r) => r.id)));
  };

  const deselectAll = () => {
    setSelectedRequestIds(new Set());
  };

  /** Helper to generate test drafts for a single request given active strategies */
  const buildDraftsForRequest = (req: RequestDefinition): TestCaseDraft[] => {
    const drafts: TestCaseDraft[] = [];
    const expectedStatus = req.validResponseExample?.expectedStatusCode ?? 200;
    const expectedContentType = req.validResponseExample?.expectedContentType ?? "application/json";
    const maxMs = req.expectedResponseTimeMs || 1000;
    const enabled = req.destructiveness === "safe";

    // 1. BASELINE
    if (selectedStrategies.has("baseline")) {
      const assertions: Assertion[] = [
        {
          id: makeLocalAssertionId(),
          type: "status_code_equals",
          expectedStatusCode: expectedStatus
        },
        {
          id: makeLocalAssertionId(),
          type: "response_time_under",
          maxMs
        }
      ];

      if (req.validResponseExample) {
        assertions.push({
          id: makeLocalAssertionId(),
          type: "header_contains",
          headerName: "content-type",
          expectedSubstring: expectedContentType,
          caseSensitive: false
        });

        if (req.validResponseExample.body) {
          try {
            const parsed = JSON.parse(req.validResponseExample.body);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              const properties: Record<string, unknown> = {};
              for (const [k, v] of Object.entries(parsed)) {
                properties[k] = { type: v === null ? "null" : Array.isArray(v) ? "array" : typeof v };
              }
              assertions.push({
                id: makeLocalAssertionId(),
                type: "body_json_schema",
                schema: { type: "object", properties, required: Object.keys(properties) }
              });
            }
          } catch {
            // non-json
          }
        }
      }

      drafts.push({
        requestId: req.id,
        name: `${req.name} - Baseline & SLA`,
        description: `Baseline happy path: checks HTTP ${expectedStatus} and response time under ${maxMs}ms.`,
        source: "generated",
        mutationType: "none",
        mutationDescription: "Base request without mutations",
        body: req.body,
        enabled,
        assertions
      });
    }

    // 2. REMOVED FIELDS (Body, Form, Query, Path, Auth)
    if (selectedStrategies.has("removed_fields")) {
      if (req.body.mode === "json" && req.body.content) {
        const parsed = tryParseJson(req.body.content);
        if (parsed) {
          for (const key of Object.keys(parsed)) {
            const mutated = { ...parsed };
            delete mutated[key];
            drafts.push({
              requestId: req.id,
              name: `${req.name} - Missing '${key}'`,
              description: `Negative test: Omits property '${key}' from JSON body to test validation handling.`,
              source: "generated",
              mutationType: "removed_fields",
              mutationDescription: `Removed top-level field '${key}' from JSON payload`,
              body: { mode: "json", content: JSON.stringify(mutated, null, 2) },
              enabled,
              assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
            });
          }

          // Empty JSON body test
          drafts.push({
            requestId: req.id,
            name: `${req.name} - Empty JSON Payload`,
            description: "Negative test: Sends empty JSON payload '{}' to verify payload requirements.",
            source: "generated",
            mutationType: "empty_payload",
            mutationDescription: "Empty JSON payload '{}'",
            body: { mode: "json", content: "{}" },
            enabled,
            assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
          });
        }
      } else if (
        (req.body.mode === "form-urlencoded" || req.body.mode === "multipart") &&
        req.body.fields.length > 0
      ) {
        for (const field of req.body.fields) {
          if (!field.name) continue;
          drafts.push({
            requestId: req.id,
            name: `${req.name} - Missing Field '${field.name}'`,
            description: `Negative test: Omits form field '${field.name}'.`,
            source: "generated",
            mutationType: "removed_fields",
            mutationDescription: `Removed form field '${field.name}'`,
            body: { mode: req.body.mode, fields: req.body.fields.filter((f) => f.name !== field.name) },
            enabled,
            assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
          });
        }
      }

      if (req.queryParams.length > 0) {
        for (const param of req.queryParams) {
          if (!param.name) continue;
          drafts.push({
            requestId: req.id,
            name: `${req.name} - Missing Query Param '${param.name}'`,
            description: `Negative test: Omits query parameter '${param.name}'.`,
            source: "generated",
            mutationType: "removed_fields",
            mutationDescription: `Omitted query parameter '${param.name}'`,
            queryParams: req.queryParams.filter((q) => q.name !== param.name),
            body: req.body,
            enabled,
            assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
          });
        }
      }

      if (req.pathParams.length > 0) {
        for (const param of req.pathParams) {
          if (!param.name) continue;
          drafts.push({
            requestId: req.id,
            name: `${req.name} - Empty Path Param '${param.name}'`,
            description: `Negative test: Sets path parameter '${param.name}' to empty string.`,
            source: "generated",
            mutationType: "removed_fields",
            mutationDescription: `Set path param '${param.name}' to empty string`,
            pathParams: req.pathParams.map((p) => (p.name === param.name ? { ...p, value: "" } : p)),
            body: req.body,
            enabled,
            assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
          });
        }
      }

      const authHeader = req.headers.find((h) => h.name.toLowerCase() === "authorization");
      if (authHeader) {
        drafts.push({
          requestId: req.id,
          name: `${req.name} - Missing Authorization Header`,
          description: "Auth test: Dispatches request without Authorization header to test auth enforcement.",
          source: "generated",
          mutationType: "removed_fields",
          mutationDescription: "Omitted Authorization header",
          headers: req.headers.filter((h) => h.name.toLowerCase() !== "authorization"),
          body: req.body,
          enabled,
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
        });
      }
    }

    // 3. ADDED FIELDS, PARAMS & PROBES
    if (selectedStrategies.has("added_fields")) {
      if (req.body.mode === "json" && req.body.content) {
        const parsed = tryParseJson(req.body.content);
        if (parsed) {
          // Extra unexpected fields
          const withExtra = {
            ...parsed,
            __unexpected_fuzz_prop__: "unexpected_value",
            isAdmin: true
          };
          drafts.push({
            requestId: req.id,
            name: `${req.name} - Unexpected Extra Fields`,
            description: "Resilience test: Injects unexpected properties (__unexpected_fuzz_prop__, isAdmin).",
            source: "generated",
            mutationType: "added_fields",
            mutationDescription: "Injected unexpected properties into JSON body",
            body: { mode: "json", content: JSON.stringify(withExtra, null, 2) },
            enabled,
            assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
          });

          // Type mutation
          const withTypeMutations: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === "string") withTypeMutations[k] = [1, 2, 3];
            else if (typeof v === "number") withTypeMutations[k] = "invalid_numeric_string";
            else withTypeMutations[k] = null;
          }
          drafts.push({
            requestId: req.id,
            name: `${req.name} - Type Mismatch Mutation`,
            description: "Resilience test: Mutates value types to wrong structures (arrays for strings, strings for numbers).",
            source: "generated",
            mutationType: "type_mutation",
            mutationDescription: "Corrupted value types in JSON body",
            body: { mode: "json", content: JSON.stringify(withTypeMutations, null, 2) },
            enabled,
            assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
          });

          // Probe characters
          const withProbes: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(parsed)) {
            withProbes[k] = typeof v === "string" ? `' OR '1'='1' -- <script>alert(1)</script>` : v;
          }
          drafts.push({
            requestId: req.id,
            name: `${req.name} - Boundary & Injection Probes`,
            description: "Security/Resilience: Injects SQL/XSS probes and special characters.",
            source: "generated",
            mutationType: "added_fields",
            mutationDescription: "Injected SQL/XSS probe characters",
            body: { mode: "json", content: JSON.stringify(withProbes, null, 2) },
            enabled,
            assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
          });
        }
      }

      // Query param fuzzing & injected admin params
      if (req.queryParams.length > 0) {
        drafts.push({
          requestId: req.id,
          name: `${req.name} - Injected Admin Query Params`,
          description: "Security: Injects ?__admin=true&role=superuser to test query validation.",
          source: "generated",
          mutationType: "added_fields",
          mutationDescription: "Injected admin query parameters",
          queryParams: [
            ...req.queryParams,
            { id: makeLocalAssertionId(), name: "__admin", value: "true", enabled: true, required: false, type: "string" as const },
            { id: makeLocalAssertionId(), name: "role", value: "superuser", enabled: true, required: false, type: "string" as const }
          ],
          body: req.body,
          enabled,
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
        });
      }

      // Path param fuzzing (traversal & SQL probe)
      if (req.pathParams.length > 0) {
        for (const param of req.pathParams) {
          drafts.push({
            requestId: req.id,
            name: `${req.name} - Path Traversal Probe '${param.name}'`,
            description: `Security: Injects '../../../etc/passwd' into path param '${param.name}'.`,
            source: "generated",
            mutationType: "added_fields",
            mutationDescription: `Injected path traversal into '${param.name}'`,
            pathParams: req.pathParams.map((p) => (p.name === param.name ? { ...p, value: "../../../etc/passwd" } : p)),
            body: req.body,
            enabled,
            assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
          });
        }
      }

      // Cookie tampering
      const cookieHeaderIndex = req.headers.findIndex((h) => h.name.toLowerCase() === "cookie");
      if (cookieHeaderIndex >= 0) {
        drafts.push({
          requestId: req.id,
          name: `${req.name} - Tampered Session Cookie`,
          description: "Security: Injects expired session and role=admin cookies.",
          source: "generated",
          mutationType: "added_fields",
          mutationDescription: "Tampered session cookie values",
          headers: req.headers.map((h, i) =>
            i === cookieHeaderIndex ? { ...h, value: "session_id=expired_99999; role=admin" } : h
          ),
          body: req.body,
          enabled,
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
        });
      } else {
        drafts.push({
          requestId: req.id,
          name: `${req.name} - Injected Cookie Probe`,
          description: "Security: Sends injected Cookie header to test auth verification.",
          source: "generated",
          mutationType: "added_fields",
          mutationDescription: "Injected Cookie header",
          headers: [
            ...req.headers,
            { id: makeLocalAssertionId(), name: "Cookie", value: "session_id=probe_admin; role=admin", enabled: true }
          ],
          body: req.body,
          enabled,
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
        });
      }
    }

    // 4. OVERFLOW PAYLOAD
    if (selectedStrategies.has("overflow_payload")) {
      const overflowBuffer = "A".repeat(10000);
      let bufferBody: RequestBody;

      if (req.body.mode === "json" && req.body.content) {
        const parsed = tryParseJson(req.body.content);
        if (parsed) {
          const mutated: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(parsed)) {
            mutated[k] = typeof v === "string" ? overflowBuffer : v;
          }
          mutated["__overflow_buffer__"] = overflowBuffer;
          bufferBody = { mode: "json", content: JSON.stringify(mutated, null, 2) };
        } else {
          bufferBody = { mode: "json", content: JSON.stringify({ overflow: overflowBuffer }) };
        }
      } else if (req.body.mode === "raw") {
        bufferBody = { mode: "raw", content: overflowBuffer, contentType: req.body.contentType || "text/plain" };
      } else {
        bufferBody = { mode: "json", content: JSON.stringify({ payload: overflowBuffer }) };
      }

      drafts.push({
        requestId: req.id,
        name: `${req.name} - String Buffer Overflow (10KB)`,
        description: "Stress/Overflow: Sends a 10KB string payload to test memory limits and buffer handling.",
        source: "generated",
        mutationType: "overflow_payload",
        mutationDescription: "Injected 10KB string buffer overflow into request body",
        body: bufferBody,
        enabled,
        assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 3 }]
      });

      if (req.body.mode === "json" && req.body.content) {
        const parsed = tryParseJson(req.body.content);
        if (parsed) {
          const mutatedNumbers: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(parsed)) {
            mutatedNumbers[k] = typeof v === "number" ? Number.MAX_SAFE_INTEGER : v;
          }
          mutatedNumbers["__max_safe_int__"] = Number.MAX_SAFE_INTEGER;
          mutatedNumbers["__extreme_numeric__"] = "999999999999999999999999999999";

          drafts.push({
            requestId: req.id,
            name: `${req.name} - Numeric Boundary Overflow`,
            description: "Resilience: Sends MAX_SAFE_INTEGER and extreme numeric boundaries.",
            source: "generated",
            mutationType: "overflow_payload",
            mutationDescription: "Injected MAX_SAFE_INTEGER and extreme numeric boundaries",
            body: { mode: "json", content: JSON.stringify(mutatedNumbers, null, 2) },
            enabled,
            assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 3 }]
          });
        }
      }

      if (req.queryParams.length > 0) {
        drafts.push({
          requestId: req.id,
          name: `${req.name} - Query Parameter Buffer Overflow (2KB)`,
          description: "Stress/Overflow: Injects 2KB string buffer into all query parameters.",
          source: "generated",
          mutationType: "overflow_payload",
          mutationDescription: "Injected 2KB buffer into query parameters",
          queryParams: req.queryParams.map((q) => ({ ...q, value: "B".repeat(2000) })),
          body: req.body,
          enabled,
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 3 }]
        });
      }

      if (req.pathParams.length > 0) {
        drafts.push({
          requestId: req.id,
          name: `${req.name} - Path Parameter Buffer Overflow (500B)`,
          description: "Stress/Overflow: Injects 500-byte string buffer into path parameters.",
          source: "generated",
          mutationType: "overflow_payload",
          mutationDescription: "Injected 500-byte buffer into path parameters",
          pathParams: req.pathParams.map((p) => ({ ...p, value: "P".repeat(500) })),
          body: req.body,
          enabled,
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 3 }]
        });
      }
    }

    return drafts;
  };

  const previewDrafts = useMemo(() => {
    const drafts: TestCaseDraft[] = [];
    for (const req of targetRequests) {
      drafts.push(...buildDraftsForRequest(req));
    }
    return drafts;
  }, [targetRequests, selectedStrategies]);

  const handleGenerateClick = async () => {
    if (previewDrafts.length === 0) return;
    setGenerating(true);

    try {
      await onGenerate(previewDrafts);
      onClose();
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Modal
      open={open}
      maxWidthClass="max-w-3xl"
      title="Auto-Generate Test Cases"
      onClose={onClose}
      footer={
        <div className="flex w-full items-center justify-between">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {targetRequests.length} request{targetRequests.length === 1 ? "" : "s"} &rarr;{" "}
            <strong className="text-slate-800 dark:text-slate-200">
              {previewDrafts.length} test case{previewDrafts.length === 1 ? "" : "s"}
            </strong>
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose} disabled={generating}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleGenerateClick}
              disabled={generating || previewDrafts.length === 0}
            >
              {generating ? "Generating…" : `Generate ${previewDrafts.length} Tests`}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Scope selector */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Target Requests
          </label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`rounded-lg border p-2 text-center text-xs font-medium transition-colors ${
                scope === "all"
                  ? "border-veyra-600 bg-veyra-50 text-veyra-700 dark:border-veyra-500 dark:bg-veyra-950/40 dark:text-veyra-300"
                  : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-300"
              }`}
            >
              <div>All Requests</div>
              <div className="text-[10px] text-slate-400">({requests.length})</div>
            </button>

            <button
              type="button"
              onClick={() => setScope("category")}
              className={`rounded-lg border p-2 text-center text-xs font-medium transition-colors ${
                scope === "category"
                  ? "border-veyra-600 bg-veyra-50 text-veyra-700 dark:border-veyra-500 dark:bg-veyra-950/40 dark:text-veyra-300"
                  : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-300"
              }`}
            >
              <div>By Category</div>
              <div className="text-[10px] text-slate-400">({categories.length + 1} categories)</div>
            </button>

            <button
              type="button"
              onClick={() => setScope("selected")}
              className={`rounded-lg border p-2 text-center text-xs font-medium transition-colors ${
                scope === "selected"
                  ? "border-veyra-600 bg-veyra-50 text-veyra-700 dark:border-veyra-500 dark:bg-veyra-950/40 dark:text-veyra-300"
                  : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-300"
              }`}
            >
              <div>Selected ({selectedRequestIds.size})</div>
              <div className="text-[10px] text-slate-400">Custom selection</div>
            </button>
          </div>
        </div>

        {/* Category picker when scope === 'category' */}
        {scope === "category" && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Select Category
            </label>
            <select
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({requests.filter((r) => r.categoryId === c.id).length} requests)
                </option>
              ))}
              <option value="uncategorized">
                Uncategorized ({requests.filter((r) => !r.categoryId).length} requests)
              </option>
            </select>
          </div>
        )}

        {/* Request multi-select checklist when scope === 'selected' */}
        {scope === "selected" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Select requests to generate tests for:</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={selectAll}
                  className="text-veyra-600 hover:underline dark:text-veyra-400"
                >
                  Select all
                </button>
                <span>&bull;</span>
                <button
                  type="button"
                  onClick={deselectAll}
                  className="text-veyra-600 hover:underline dark:text-veyra-400"
                >
                  Deselect all
                </button>
              </div>
            </div>
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-800">
              {requests.map((r) => (
                <label
                  key={r.id}
                  className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-900"
                >
                  <input
                    type="checkbox"
                    checked={selectedRequestIds.has(r.id)}
                    onChange={() => toggleRequestSelection(r.id)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <MethodBadge method={r.method} />
                  <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-300">
                    {r.name}
                  </span>
                  <span className="truncate font-mono text-[11px] text-slate-400">
                    {r.route}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Generation & Mutation Strategies */}
        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Mutation & Test Strategies
          </label>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {STRATEGY_OPTIONS.map((strat) => {
              const active = selectedStrategies.has(strat.id);
              return (
                <div
                  key={strat.id}
                  onClick={() => toggleStrategy(strat.id)}
                  className={`cursor-pointer rounded-lg border p-3 transition-colors ${
                    active
                      ? "border-veyra-500/70 bg-veyra-50/50 dark:border-veyra-500/50 dark:bg-veyra-950/30"
                      : "border-slate-200 bg-white opacity-70 hover:opacity-100 dark:border-slate-800 dark:bg-slate-900/50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleStrategy(strat.id)}
                        className="h-4 w-4 rounded border-slate-300 accent-veyra-600"
                      />
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {strat.name}
                      </span>
                    </div>
                    <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {strat.badge}
                    </span>
                  </div>
                  <p className="mt-1.5 pl-6 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {strat.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Preview List */}
        {previewDrafts.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold uppercase tracking-wider">
                Preview of Generated Cases ({previewDrafts.length})
              </span>
              <span>Leaves base requests untouched</span>
            </div>
            <div className="max-h-36 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/50 text-xs dark:divide-slate-900 dark:border-slate-800 dark:bg-slate-900/30">
              {previewDrafts.slice(0, 15).map((draft, idx) => (
                <div key={idx} className="flex items-center justify-between px-3 py-1.5">
                  <div className="flex items-center gap-2 truncate">
                    <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                      {draft.name}
                    </span>
                  </div>
                  <span className="shrink-0 rounded bg-slate-200/60 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {draft.mutationType || "none"}
                  </span>
                </div>
              ))}
              {previewDrafts.length > 15 && (
                <div className="p-2 text-center text-[11px] text-slate-400">
                  + {previewDrafts.length - 15} more test cases
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
