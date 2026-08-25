import { useEffect, useMemo, useState } from "react";
import { Button } from "./Button";
import { TextField } from "./TextField";
import { KeyValueTable } from "./KeyValueTable";
import { BodyEditor } from "./BodyEditor";
import { ResponsePane } from "./ResponsePane";
import { RequestAnalysisCenter } from "./RequestAnalysisCenter";
import { OfflineTestGeneratorModal } from "./OfflineTestGeneratorModal";
import { useRequestsStore } from "../stores/requestsStore";
import { useDebouncedCallback } from "../utils/useDebouncedCallback";
import { executeApi } from "../services/executeApi";
import { testCasesApi } from "../services/testCasesApi";
import { toast } from "../stores/toastStore";
import {
  emptyExtractionRule,
  emptyQueryParam,
  makeLocalId,
  type ComputationalPower,
  type CookieChange,
  type Destructiveness,
  type ExecuteResult,
  type HttpMethod,
  type PathParam,
  type RequestDefinition,
  type RequestDraft
} from "../models/request";

const METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
const TABS = ["params", "headers", "body", "example", "extract", "settings", "cookies"] as const;
type Tab = (typeof TABS)[number];

const PATH_PLACEHOLDER = /\{([^{}]+)\}/g;

function extractPathParamNames(route: string): string[] {
  const names: string[] = [];
  for (const match of route.matchAll(PATH_PLACEHOLDER)) {
    if (!names.includes(match[1])) names.push(match[1]);
  }
  return names;
}

/** Keep pathParams in sync with `{name}` tokens in the route, preserving existing values. */
function reconcilePathParams(route: string, existing: PathParam[]): PathParam[] {
  const names = extractPathParamNames(route);
  return names.map((name) => existing.find((p) => p.name === name) ?? { id: makeLocalId(), name, value: "" });
}

function draftFromRequest(request: RequestDefinition): RequestDraft {
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...draft } = request;
  return draft;
}

export function RequestEditor({ request }: { request: RequestDefinition }) {
  const { saveRequest, deleteRequest, duplicateRequest, categories, projectSlug } = useRequestsStore();
  const [draft, setDraft] = useState<RequestDraft>(draftFromRequest(request));
  const [tab, setTab] = useState<Tab>("params");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<ExecuteResult | null>(null);

  // Reset local state whenever a different request is selected.
  useEffect(() => {
    setDraft(draftFromRequest(request));
    setResult(null);
    setSaveState("idle");
  }, [request.id]);

  const debouncedSave = useDebouncedCallback(async (next: RequestDraft) => {
    setSaveState("saving");
    try {
      await saveRequest(request.id, next);
      setSaveState("saved");
      setTimeout(() => setSaveState((s) => (s === "saved" ? "idle" : s)), 1500);
    } catch (error) {
      setSaveState("error");
      toast.error(error instanceof Error ? error.message : "Could not save request");
    }
  }, 600);

  const update = (patch: Partial<RequestDraft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    debouncedSave(next);
  };

  const updateRoute = (route: string) => {
    update({ route, pathParams: reconcilePathParams(route, draft.pathParams) });
  };

  const urlPreview = useMemo(() => {
    let route = draft.route;
    for (const param of draft.pathParams) {
      if (param.value) route = route.replace(`{${param.name}}`, param.value);
    }
    const enabledQuery = draft.queryParams.filter((q) => q.enabled && q.name);
    const query = enabledQuery.length
      ? `?${enabledQuery.map((q) => `${q.name}=${q.value}`).join("&")}`
      : "";
    return `${draft.baseUrl}${route.startsWith("/") || !route ? "" : "/"}${route}${query}`;
  }, [draft.baseUrl, draft.route, draft.pathParams, draft.queryParams]);

  const handleSend = async () => {
    setSending(true);
    try {
      const response = await executeApi.execute(useRequestsStore.getState().projectSlug!, draft);
      setResult(response);

      const captured = response.extracted?.filter((e) => e.value !== undefined) ?? [];
      const failed = response.extracted?.filter((e) => e.error) ?? [];
      if (captured.length > 0) {
        toast.success(`Captured ${captured.map((e) => `$${e.variableName}$`).join(", ")}`);
      }
      if (failed.length > 0) {
        toast.error(`Could not extract ${failed.map((e) => `$${e.variableName}$`).join(", ")}`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not execute request");
    } finally {
      setSending(false);
    }
  };

  // Cmd/Ctrl+Enter sends the request, mirroring Postman/Insomnia — mirrors
  // Modal.tsx's document-level keydown pattern.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        if (!sending && draft.baseUrl) void handleSend();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [draft, sending]);

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${draft.name || "this request"}"? This cannot be undone.`)) return;
    try {
      await deleteRequest(request.id);
      toast.success("Request deleted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete request");
    }
  };

  const handleDuplicate = async () => {
    try {
      const copy = await duplicateRequest(request.id);
      toast.success(`Duplicated as "${copy.name}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not duplicate request");
    }
  };

  const [showOfflineGenModal, setShowOfflineGenModal] = useState(false);

  const handleSaveGeneratedTests = async (tests: Array<{ name: string; description: string; mutationType?: string; mutationDescription?: string; body?: unknown; assertions: unknown[] }>) => {
    if (!projectSlug) return;
    let savedCount = 0;
    for (const t of tests) {
      await testCasesApi.create(projectSlug, {
        requestId: request.id,
        name: t.name,
        description: t.description,
        source: "generated",
        mutationType: (t.mutationType as never) || "none",
        mutationDescription: t.mutationDescription,
        body: (t.body as never) || undefined,
        assertions: t.assertions as never,
        enabled: true
      });
      savedCount++;
    }
    toast.success(`Generated and saved ${savedCount} test case(s).`);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-slate-200 p-4 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <input
            value={draft.name}
            onChange={(event) => update({ name: event.target.value })}
            placeholder="Request name"
            className="flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-lg font-semibold outline-none hover:border-slate-200 focus:border-veyra-500 focus:bg-white focus:ring-1 focus:ring-veyra-500 dark:hover:border-slate-800 dark:focus:bg-slate-950"
          />
          <SaveIndicator state={saveState} />
          <Button
            variant="secondary"
            onClick={() => setShowOfflineGenModal(true)}
            title="Generate comprehensive offline smart tests"
          >
            ⚡ Smart Tests
          </Button>
          <Button variant="ghost" onClick={handleDuplicate}>
            Duplicate
          </Button>
          <Button
            variant="ghost"
            onClick={handleDelete}
            className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950"
          >
            Delete
          </Button>
        </div>

        <div className="mt-3 flex gap-2">
          <select
            value={draft.method}
            onChange={(event) => update({ method: event.target.value as HttpMethod })}
            className="rounded-md border border-slate-300 bg-white px-2 py-2 text-sm font-bold outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <input
            value={draft.baseUrl}
            onChange={(event) => update({ baseUrl: event.target.value })}
            placeholder="https://api.example.com"
            className="w-64 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            value={draft.route}
            onChange={(event) => updateRoute(event.target.value)}
            placeholder="/users/{id}"
            className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <Button
            variant="primary"
            onClick={handleSend}
            disabled={sending || !draft.baseUrl}
            title="Send (Ctrl+Enter / Cmd+Enter)"
          >
            {sending ? "Sending…" : "Send"}
          </Button>
        </div>
        {urlPreview && (
          <p className="mt-1.5 truncate font-mono text-xs text-slate-500 dark:text-slate-400">{urlPreview}</p>
        )}
      </div>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div className="flex w-1/2 min-w-0 flex-col border-r border-slate-200 p-4 dark:border-slate-800">
          <div className="no-scrollbar mb-3 flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-200 pb-2 dark:border-slate-800">
            {TABS.map((t) => {
              let badge: number | null = null;
              if (t === "params") {
                const count =
                  draft.queryParams.filter((q) => q.enabled && q.name).length +
                  draft.pathParams.filter((p) => p.value).length;
                if (count > 0) badge = count;
              } else if (t === "headers") {
                const count = draft.headers.filter((h) => h.enabled && h.name).length;
                if (count > 0) badge = count;
              } else if (t === "extract") {
                if (draft.extractionRules.length > 0) badge = draft.extractionRules.length;
              } else if (t === "cookies" && result?.cookieChanges && result.cookieChanges.length > 0) {
                badge = result.cookieChanges.length;
              }

              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium capitalize whitespace-nowrap transition-all ${
                    tab === t
                      ? "bg-veyra-100 font-semibold text-veyra-700 dark:bg-veyra-600/25 dark:text-veyra-300 shadow-xs"
                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200"
                  }`}
                >
                  <span>{t}</span>
                  {badge !== null && (
                    <span
                      className={`inline-flex items-center justify-center rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        tab === t
                          ? "bg-veyra-200 text-veyra-900 dark:bg-veyra-500/30 dark:text-veyra-200"
                          : "bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            {tab === "params" && (
            <div className="space-y-6">
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                  Path Parameters
                </h3>
                {draft.pathParams.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Add <code>{"{name}"}</code> to the route to create one.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {draft.pathParams.map((param) => (
                      <div key={param.id} className="flex items-center gap-2">
                        <span className="w-32 shrink-0 truncate font-mono text-sm text-slate-600 dark:text-slate-300">
                          {param.name}
                        </span>
                        <input
                          value={param.value}
                          onChange={(event) =>
                            update({
                              pathParams: draft.pathParams.map((p) =>
                                p.id === param.id ? { ...p, value: event.target.value } : p
                              )
                            })
                          }
                          placeholder="Value"
                          className="flex-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                  Query Parameters
                </h3>
                <KeyValueTable
                  rows={draft.queryParams}
                  onChange={(queryParams) => update({ queryParams })}
                  createRow={emptyQueryParam}
                  addLabel="Add query param"
                />
              </section>
            </div>
          )}

          {tab === "headers" && (
            <KeyValueTable
              rows={draft.headers}
              onChange={(headers) => update({ headers })}
              createRow={() => ({ id: makeLocalId(), name: "", value: "", enabled: true })}
              addLabel="Add header"
            />
          )}

          {tab === "body" && <BodyEditor body={draft.body} onChange={(body) => update({ body })} />}

          {tab === "example" && (
            <div className="space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                A known-valid response, used later to generate tests automatically.
              </p>
              <div className="flex gap-3">
                <TextField
                  label="Expected status"
                  type="number"
                  value={draft.validResponseExample?.expectedStatusCode ?? 200}
                  onChange={(event) =>
                    update({
                      validResponseExample: {
                        expectedStatusCode: Number(event.target.value) || 200,
                        expectedContentType: draft.validResponseExample?.expectedContentType ?? "application/json",
                        body: draft.validResponseExample?.body ?? ""
                      }
                    })
                  }
                />
                <TextField
                  label="Expected content type"
                  value={draft.validResponseExample?.expectedContentType ?? "application/json"}
                  onChange={(event) =>
                    update({
                      validResponseExample: {
                        expectedStatusCode: draft.validResponseExample?.expectedStatusCode ?? 200,
                        expectedContentType: event.target.value,
                        body: draft.validResponseExample?.body ?? ""
                      }
                    })
                  }
                />
              </div>
              <TextField
                label="Example response body"
                multiline
                value={draft.validResponseExample?.body ?? ""}
                onChange={(event) =>
                  update({
                    validResponseExample: {
                      expectedStatusCode: draft.validResponseExample?.expectedStatusCode ?? 200,
                      expectedContentType: draft.validResponseExample?.expectedContentType ?? "application/json",
                      body: event.target.value
                    }
                  })
                }
              />
            </div>
          )}

          {tab === "extract" && (
            <div className="space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                After a successful Send, each rule captures a value from the JSON response into a
                variable — usable by <code>$NAME$</code> in this or any other request (e.g. capture a
                login's access token, then reference it in the next request's Authorization header).
              </p>
              {draft.extractionRules.length === 0 && (
                <p className="text-sm text-slate-500 dark:text-slate-400">No extraction rules yet.</p>
              )}
              <div className="space-y-2">
                {draft.extractionRules.map((rule) => (
                  <div key={rule.id} className="flex items-center gap-2">
                    <input
                      value={rule.variableName}
                      placeholder="VARIABLE_NAME"
                      onChange={(event) =>
                        update({
                          extractionRules: draft.extractionRules.map((r) =>
                            r.id === rule.id ? { ...r, variableName: event.target.value } : r
                          )
                        })
                      }
                      className="w-40 rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                    <input
                      value={rule.jsonPath}
                      placeholder="$.access_token"
                      onChange={(event) =>
                        update({
                          extractionRules: draft.extractionRules.map((r) =>
                            r.id === rule.id ? { ...r, jsonPath: event.target.value } : r
                          )
                        })
                      }
                      className="flex-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                    <Button
                      variant="ghost"
                      onClick={() =>
                        update({ extractionRules: draft.extractionRules.filter((r) => r.id !== rule.id) })
                      }
                      aria-label={`Remove rule for ${rule.variableName || "this rule"}`}
                      className="shrink-0 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950"
                    >
                      ✕
                    </Button>
                  </div>
                ))}
              </div>
              <Button onClick={() => update({ extractionRules: [...draft.extractionRules, emptyExtractionRule()] })}>
                Add extraction rule
              </Button>
            </div>
          )}

          {tab === "settings" && (
            <div className="space-y-4">
              <TextField
                label="Description"
                multiline
                value={draft.description}
                onChange={(event) => update({ description: event.target.value })}
              />
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Category
                </label>
                <select
                  value={draft.categoryId ?? ""}
                  onChange={(event) => update({ categoryId: event.target.value || null })}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="">Uncategorized</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <TextField
                label="Expected response time (ms)"
                type="number"
                value={draft.expectedResponseTimeMs}
                onChange={(event) => update({ expectedResponseTimeMs: Number(event.target.value) || 1000 })}
              />
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Computational power
                </label>
                <select
                  value={draft.computationalPower}
                  onChange={(event) => update({ computationalPower: event.target.value as ComputationalPower })}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="low">Low</option>
                  <option value="mid">Mid</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Safety classification
                </label>
                <select
                  value={draft.destructiveness}
                  onChange={(event) => update({ destructiveness: event.target.value as Destructiveness })}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="safe">Safe</option>
                  <option value="potentially_destructive">Potentially destructive</option>
                  <option value="destructive">Destructive</option>
                </select>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Controls which automatically generated tests may run without explicit confirmation.
                </p>
              </div>
              <div>
                <label
                  htmlFor="request-tls-override"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  TLS verification
                </label>
                <select
                  id="request-tls-override"
                  value={draft.verifyTls === null ? "inherit" : draft.verifyTls ? "verify" : "allow"}
                  onChange={(event) => {
                    const v = event.target.value;
                    update({ verifyTls: v === "inherit" ? null : v === "verify" });
                  }}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="inherit">Inherit (from environment / project)</option>
                  <option value="verify">Verify certificate</option>
                  <option value="allow">Allow self-signed</option>
                </select>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Request-level override is the highest precedence: request &gt; environment &gt; project.
                </p>
              </div>
            </div>
          )}
          {tab === "cookies" && (
            <div className="space-y-5">
              {!result ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Send the request to see cookie activity here.
                </p>
              ) : (
                <>
                  {/* Sent cookies */}
                  <section>
                    <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                      Sent
                    </h3>
                    {result.request.headers["Cookie"] || result.request.headers["cookie"] ? (
                      <p className="rounded-md bg-slate-100 p-2 font-mono text-xs dark:bg-slate-900">
                        {result.request.headers["Cookie"] ?? result.request.headers["cookie"]}
                      </p>
                    ) : (
                      <p className="text-sm text-slate-500 dark:text-slate-400">No cookies sent.</p>
                    )}
                  </section>

                  {/* Received Set-Cookie */}
                  <section>
                    <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                      Received
                    </h3>
                    {result.response?.headers["set-cookie"] ? (
                      <p className="rounded-md bg-slate-100 p-2 font-mono text-xs dark:bg-slate-900">
                        {result.response.headers["set-cookie"]}
                      </p>
                    ) : (
                      <p className="text-sm text-slate-500 dark:text-slate-400">No Set-Cookie headers.</p>
                    )}
                  </section>

                  {/* Cookie jar changes */}
                  <section>
                    <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                      Changes
                    </h3>
                    {result.cookieChanges && result.cookieChanges.length > 0 ? (
                      <ul className="space-y-1 text-xs">
                        {result.cookieChanges.map((change, i) => (
                          <EditorCookieChangeRow key={i} change={change} />
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-slate-500 dark:text-slate-400">No cookie jar changes.</p>
                    )}
                  </section>
                </>
              )}
            </div>
          )}
          </div>
        </div>

        <div className="w-1/2 min-w-0 overflow-y-auto p-4 space-y-4">
          <RequestAnalysisCenter result={result} request={request} />
        </div>
      </div>

      <OfflineTestGeneratorModal
        open={showOfflineGenModal}
        request={request}
        onClose={() => setShowOfflineGenModal(false)}
        onAddTests={handleSaveGeneratedTests}
      />
    </div>
  );
}

function SaveIndicator({ state }: { state: "idle" | "saving" | "saved" | "error" }) {
  if (state === "idle") return null;
  const label = state === "saving" ? "Saving…" : state === "saved" ? "Saved" : "Save failed";
  const color =
    state === "error"
      ? "text-red-600 dark:text-red-400"
      : "text-slate-500 dark:text-slate-400";
  return <span className={`text-xs ${color}`}>{label}</span>;
}

const EDITOR_CHANGE_ICONS: Record<string, { icon: string; color: string; label: string }> = {
  added:   { icon: "+", color: "text-emerald-600 dark:text-emerald-400", label: "Added" },
  updated: { icon: "↺", color: "text-sky-600 dark:text-sky-400",     label: "Updated" },
  deleted: { icon: "−", color: "text-red-600 dark:text-red-400",     label: "Deleted" },
  expired: { icon: "⌛", color: "text-slate-500 dark:text-slate-400",  label: "Expired" },
  ignored: { icon: "✕", color: "text-amber-600 dark:text-amber-400",  label: "Ignored" }
};

function EditorCookieChangeRow({ change }: { change: CookieChange }) {
  const meta = EDITOR_CHANGE_ICONS[change.action] ?? EDITOR_CHANGE_ICONS.ignored;
  return (
    <li className="flex items-start gap-1.5">
      <span className={`shrink-0 font-bold ${meta.color}`}>{meta.icon}</span>
      <span>
        <span className="font-mono">{change.name}</span>
        {change.domain && (
          <span className="text-slate-500 dark:text-slate-400"> ({change.domain})</span>
        )}
        <span className={`ml-1.5 ${meta.color}`}>{meta.label}</span>
        {change.reason && (
          <span className="ml-1.5 text-slate-500 dark:text-slate-400">— {change.reason}</span>
        )}
      </span>
    </li>
  );
}
