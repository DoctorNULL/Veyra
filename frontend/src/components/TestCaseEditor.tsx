import { useEffect, useRef, useState } from "react";
import { Button } from "./Button";
import { toast } from "../stores/toastStore";
import { useDebouncedCallback } from "../utils/useDebouncedCallback";
import {
  ASSERTION_TYPE_LABELS,
  MUTATION_TYPE_LABELS,
  emptyAssertion,
  type Assertion,
  type AssertionType,
  type MutationType,
  type TestCase,
  type TestCaseDraft
} from "../models/testCase";
import {
  emptyHeader,
  emptyPathParam,
  emptyQueryParam,
  type Header,
  type PathParam,
  type QueryParam,
  type RequestBody
} from "../models/request";

interface TestCaseEditorProps {
  testCase: TestCase;
  onSave: (id: string, patch: Partial<TestCaseDraft>) => Promise<void>;
  onDelete: (id: string) => void;
}

const INPUT_CLASS = "w-full rounded-md border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900";

type OverrideTab = "body" | "queryParams" | "pathParams" | "headers";

export function TestCaseEditor({ testCase, onSave, onDelete }: TestCaseEditorProps) {
  const [draft, setDraft] = useState(testCase);
  const [activeTab, setActiveTab] = useState<OverrideTab>("body");
  const draftRef = useRef(draft);

  const debouncedSave = useDebouncedCallback((next: TestCase) => {
    const { id, name, description, source, mutationType, mutationDescription, headers, queryParams, pathParams, body, enabled, requestId, assertions } = next;
    onSave(id, { name, description, source, mutationType, mutationDescription, headers, queryParams, pathParams, body, enabled, requestId, assertions }).catch((err) => {
      toast.error(err instanceof Error ? err.message : "Could not save test case");
    });
  }, 500);

  useEffect(() => {
    draftRef.current = testCase;
    setDraft(testCase);
  }, [testCase]);

  const update = (patch: Partial<TestCase>) => {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    setDraft(next);
    debouncedSave(next);
  };

  const updateAssertion = (next: Assertion) => {
    update({ assertions: draftRef.current.assertions.map((a) => (a.id === next.id ? next : a)) });
  };

  const addAssertion = () => {
    update({ assertions: [...draftRef.current.assertions, emptyAssertion()] });
  };

  const removeAssertion = (id: string) => {
    update({ assertions: draftRef.current.assertions.filter((a) => a.id !== id) });
  };

  const queryParamsCount = draft.queryParams?.length ?? 0;
  const pathParamsCount = draft.pathParams?.length ?? 0;
  const headersCount = draft.headers?.length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <input
          type="text"
          value={draft.name}
          onChange={(e) => update({ name: e.target.value })}
          className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-lg font-semibold dark:border-slate-700 dark:bg-slate-900"
        />
        <Button variant="danger" onClick={() => onDelete(draft.id)}>
          Delete
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300"
          />
          Enabled
        </label>

        {draft.source === "generated" && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            Auto-Generated
          </span>
        )}

        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-slate-500 dark:text-slate-400">Mutation Strategy:</span>
          <select
            value={draft.mutationType || "none"}
            onChange={(e) => update({ mutationType: e.target.value as MutationType })}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            {(Object.keys(MUTATION_TYPE_LABELS) as MutationType[]).map((type) => (
              <option key={type} value={type}>
                {MUTATION_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <label className="block text-sm">
        <span className="mb-1 block font-medium">Description</span>
        <textarea
          value={draft.description}
          onChange={(e) => update({ description: e.target.value })}
          rows={2}
          className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
        />
      </label>

      {/* Test Case Request Overrides Panel (Body, Query, Path, Headers) */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/30">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Request Execution Overrides
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Customized body, query params, path params, or headers/cookies sent exclusively when running this test case.
            </p>
          </div>
          <span className="rounded bg-veyra-100 px-2 py-0.5 text-[11px] font-semibold text-veyra-700 dark:bg-veyra-950 dark:text-veyra-300">
            {MUTATION_TYPE_LABELS[draft.mutationType || "none"]}
          </span>
        </div>

        {/* Tab Buttons */}
        <div className="flex items-center gap-1 border-b border-slate-200 pb-2 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab("body")}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              activeTab === "body"
                ? "bg-veyra-600 text-white dark:bg-veyra-500"
                : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}
          >
            Body Override
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("queryParams")}
            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              activeTab === "queryParams"
                ? "bg-veyra-600 text-white dark:bg-veyra-500"
                : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}
          >
            <span>Query Params</span>
            {queryParamsCount > 0 && (
              <span className={`rounded-full px-1.5 text-[10px] ${activeTab === "queryParams" ? "bg-white/20 text-white" : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"}`}>
                {queryParamsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("pathParams")}
            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              activeTab === "pathParams"
                ? "bg-veyra-600 text-white dark:bg-veyra-500"
                : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}
          >
            <span>Path Params</span>
            {pathParamsCount > 0 && (
              <span className={`rounded-full px-1.5 text-[10px] ${activeTab === "pathParams" ? "bg-white/20 text-white" : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"}`}>
                {pathParamsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("headers")}
            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              activeTab === "headers"
                ? "bg-veyra-600 text-white dark:bg-veyra-500"
                : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}
          >
            <span>Headers & Cookies</span>
            {headersCount > 0 && (
              <span className={`rounded-full px-1.5 text-[10px] ${activeTab === "headers" ? "bg-white/20 text-white" : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"}`}>
                {headersCount}
              </span>
            )}
          </button>
        </div>

        {/* Tab Content */}
        <div className="pt-2">
          {activeTab === "body" && (
            <TestCaseBodyEditor
              body={draft.body}
              onChange={(body) => update({ body })}
            />
          )}

          {activeTab === "queryParams" && (
            <TestCaseQueryParamsEditor
              queryParams={draft.queryParams}
              onChange={(queryParams) => update({ queryParams })}
            />
          )}

          {activeTab === "pathParams" && (
            <TestCasePathParamsEditor
              pathParams={draft.pathParams}
              onChange={(pathParams) => update({ pathParams })}
            />
          )}

          {activeTab === "headers" && (
            <TestCaseHeadersEditor
              headers={draft.headers}
              onChange={(headers) => update({ headers })}
            />
          )}
        </div>
      </div>

      {/* Assertions */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Assertions</h3>
          <Button variant="secondary" onClick={addAssertion}>
            Add assertion
          </Button>
        </div>
        {draft.assertions.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No assertions yet.</p>
        ) : (
          <div className="space-y-2">
            {draft.assertions.map((assertion) => (
              <AssertionRow
                key={assertion.id}
                assertion={assertion}
                onChange={updateAssertion}
                onRemove={() => removeAssertion(assertion.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TestCaseBodyEditor({
  body,
  onChange
}: {
  body?: RequestBody;
  onChange: (body: RequestBody) => void;
}) {
  const currentMode = body?.mode || "none";

  const handleModeChange = (mode: RequestBody["mode"]) => {
    switch (mode) {
      case "none":
        onChange({ mode: "none" });
        break;
      case "json":
        onChange({ mode: "json", content: body?.mode === "json" ? body.content : "{}" });
        break;
      case "raw":
        onChange({ mode: "raw", content: body?.mode === "raw" ? body.content : "", contentType: "text/plain" });
        break;
      case "form-urlencoded":
        onChange({ mode: "form-urlencoded", fields: body?.mode === "form-urlencoded" ? body.fields : [] });
        break;
      case "multipart":
        onChange({ mode: "multipart", fields: body?.mode === "multipart" ? body.fields : [] });
        break;
    }
  };

  return (
    <div className="mt-2 space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400">Body Mode:</span>
        {(["none", "json", "raw", "form-urlencoded", "multipart"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => handleModeChange(mode)}
            className={`rounded px-2 py-0.5 text-xs font-medium transition-colors ${
              currentMode === mode
                ? "bg-veyra-600 text-white dark:bg-veyra-500"
                : "bg-slate-200/70 text-slate-600 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            {mode}
          </button>
        ))}
      </div>

      {currentMode === "json" && (
        <div>
          <textarea
            value={body?.mode === "json" ? body.content : ""}
            onChange={(e) => onChange({ mode: "json", content: e.target.value })}
            rows={5}
            placeholder='{"key": "mutated_value"}'
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
      )}

      {currentMode === "raw" && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Content-Type:</span>
            <input
              type="text"
              value={body?.mode === "raw" ? body.contentType : "text/plain"}
              onChange={(e) =>
                onChange({
                  mode: "raw",
                  content: body?.mode === "raw" ? body.content : "",
                  contentType: e.target.value
                })
              }
              className={`${INPUT_CLASS} max-w-xs font-mono`}
            />
          </div>
          <textarea
            value={body?.mode === "raw" ? body.content : ""}
            onChange={(e) =>
              onChange({
                mode: "raw",
                content: e.target.value,
                contentType: body?.mode === "raw" ? body.contentType : "text/plain"
              })
            }
            rows={5}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
      )}

      {(currentMode === "form-urlencoded" || currentMode === "multipart") && (
        <div className="space-y-2">
          <div className="text-xs text-slate-500">
            Form Fields ({body?.mode === currentMode ? body.fields.length : 0})
          </div>
          {(body?.mode === currentMode ? body.fields : []).map((field, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={field.name}
                onChange={(e) => {
                  if (body?.mode !== currentMode) return;
                  const nextFields = [...body.fields];
                  nextFields[idx] = { ...field, name: e.target.value };
                  onChange({ mode: currentMode, fields: nextFields });
                }}
                placeholder="Field name"
                className={`${INPUT_CLASS} font-mono`}
              />
              <input
                type="text"
                value={field.value}
                onChange={(e) => {
                  if (body?.mode !== currentMode) return;
                  const nextFields = [...body.fields];
                  nextFields[idx] = { ...field, value: e.target.value };
                  onChange({ mode: currentMode, fields: nextFields });
                }}
                placeholder="Field value"
                className={`${INPUT_CLASS} font-mono`}
              />
              <button
                type="button"
                onClick={() => {
                  if (body?.mode !== currentMode) return;
                  const nextFields = body.fields.filter((_, i) => i !== idx);
                  onChange({ mode: currentMode, fields: nextFields });
                }}
                className="text-xs text-slate-400 hover:text-red-500"
              >
                ✕
              </button>
            </div>
          ))}
          <Button
            variant="secondary"
            onClick={() => {
              const currentFields = body?.mode === currentMode ? body.fields : [];
              onChange({
                mode: currentMode,
                fields: [...currentFields, emptyHeader()]
              });
            }}
          >
            + Add field
          </Button>
        </div>
      )}
    </div>
  );
}

function TestCaseQueryParamsEditor({
  queryParams,
  onChange
}: {
  queryParams?: QueryParam[];
  onChange: (params: QueryParam[] | undefined) => void;
}) {
  const params = queryParams ?? [];

  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Overridden Query Parameters (Leave empty to inherit base request params)</span>
        {queryParams !== undefined && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="text-xs text-red-500 hover:underline"
          >
            Reset to Request Default
          </button>
        )}
      </div>

      {params.map((param, idx) => (
        <div key={param.id || idx} className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={param.enabled}
            onChange={(e) => {
              const next = [...params];
              next[idx] = { ...param, enabled: e.target.checked };
              onChange(next);
            }}
            className="h-4 w-4 rounded border-slate-300"
            title="Enable/Disable param"
          />
          <input
            type="text"
            value={param.name}
            onChange={(e) => {
              const next = [...params];
              next[idx] = { ...param, name: e.target.value };
              onChange(next);
            }}
            placeholder="Parameter Name"
            className={`${INPUT_CLASS} font-mono w-1/3`}
          />
          <input
            type="text"
            value={param.value}
            onChange={(e) => {
              const next = [...params];
              next[idx] = { ...param, value: e.target.value };
              onChange(next);
            }}
            placeholder="Parameter Value"
            className={`${INPUT_CLASS} font-mono flex-1`}
          />
          <button
            type="button"
            onClick={() => {
              onChange(params.filter((_, i) => i !== idx));
            }}
            className="text-xs text-slate-400 hover:text-red-500 px-1"
          >
            ✕
          </button>
        </div>
      ))}

      <Button
        variant="secondary"
        onClick={() => {
          onChange([...params, emptyQueryParam()]);
        }}
      >
        + Add Query Param
      </Button>
    </div>
  );
}

function TestCasePathParamsEditor({
  pathParams,
  onChange
}: {
  pathParams?: PathParam[];
  onChange: (params: PathParam[] | undefined) => void;
}) {
  const params = pathParams ?? [];

  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Overridden Path Parameters (e.g. &#123;id&#125; in route)</span>
        {pathParams !== undefined && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="text-xs text-red-500 hover:underline"
          >
            Reset to Request Default
          </button>
        )}
      </div>

      {params.map((param, idx) => (
        <div key={param.id || idx} className="flex items-center gap-2">
          <input
            type="text"
            value={param.name}
            onChange={(e) => {
              const next = [...params];
              next[idx] = { ...param, name: e.target.value };
              onChange(next);
            }}
            placeholder="Placeholder (e.g. id)"
            className={`${INPUT_CLASS} font-mono w-1/3`}
          />
          <input
            type="text"
            value={param.value}
            onChange={(e) => {
              const next = [...params];
              next[idx] = { ...param, value: e.target.value };
              onChange(next);
            }}
            placeholder="Overridden Value (e.g. 999999 or ../../etc)"
            className={`${INPUT_CLASS} font-mono flex-1`}
          />
          <button
            type="button"
            onClick={() => {
              onChange(params.filter((_, i) => i !== idx));
            }}
            className="text-xs text-slate-400 hover:text-red-500 px-1"
          >
            ✕
          </button>
        </div>
      ))}

      <Button
        variant="secondary"
        onClick={() => {
          onChange([...params, emptyPathParam()]);
        }}
      >
        + Add Path Param
      </Button>
    </div>
  );
}

function TestCaseHeadersEditor({
  headers,
  onChange
}: {
  headers?: Header[];
  onChange: (h: Header[] | undefined) => void;
}) {
  const headerList = headers ?? [];

  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Overridden Request Headers & Cookies (e.g. Cookie, Authorization)</span>
        {headers !== undefined && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="text-xs text-red-500 hover:underline"
          >
            Reset to Request Default
          </button>
        )}
      </div>

      {headerList.map((header, idx) => (
        <div key={header.id || idx} className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={header.enabled}
            onChange={(e) => {
              const next = [...headerList];
              next[idx] = { ...header, enabled: e.target.checked };
              onChange(next);
            }}
            className="h-4 w-4 rounded border-slate-300"
            title="Enable/Disable header"
          />
          <input
            type="text"
            value={header.name}
            onChange={(e) => {
              const next = [...headerList];
              next[idx] = { ...header, name: e.target.value };
              onChange(next);
            }}
            placeholder="Header Name (e.g. Cookie, Authorization)"
            className={`${INPUT_CLASS} font-mono w-1/3`}
          />
          <input
            type="text"
            value={header.value}
            onChange={(e) => {
              const next = [...headerList];
              next[idx] = { ...header, value: e.target.value };
              onChange(next);
            }}
            placeholder="Header / Cookie Value"
            className={`${INPUT_CLASS} font-mono flex-1`}
          />
          <button
            type="button"
            onClick={() => {
              onChange(headerList.filter((_, i) => i !== idx));
            }}
            className="text-xs text-slate-400 hover:text-red-500 px-1"
          >
            ✕
          </button>
        </div>
      ))}

      <Button
        variant="secondary"
        onClick={() => {
          onChange([...headerList, emptyHeader()]);
        }}
      >
        + Add Header / Cookie
      </Button>
    </div>
  );
}

function AssertionRow({
  assertion,
  onChange,
  onRemove
}: {
  assertion: Assertion;
  onChange: (next: Assertion) => void;
  onRemove: () => void;
}) {
  return (
    <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
      <div className="mb-2 flex items-center justify-between gap-2">
        <select
          value={assertion.type}
          onChange={(e) => onChange({ ...emptyAssertion(e.target.value as AssertionType), id: assertion.id })}
          className="rounded-md border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
        >
          {(Object.keys(ASSERTION_TYPE_LABELS) as AssertionType[]).map((type) => (
            <option key={type} value={type}>
              {ASSERTION_TYPE_LABELS[type]}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove assertion"
          className="text-slate-400 hover:text-red-600"
        >
          ✕
        </button>
      </div>
      <AssertionFields assertion={assertion} onChange={onChange} />
    </div>
  );
}

function AssertionFields({ assertion, onChange }: { assertion: Assertion; onChange: (next: Assertion) => void }) {
  switch (assertion.type) {
    case "status_code_equals":
      return (
        <TextField
          label="Expected status code"
          type="number"
          value={String(assertion.expectedStatusCode)}
          onChange={(v) => onChange({ ...assertion, expectedStatusCode: Number(v) || 0 })}
        />
      );

    case "header_equals":
      return (
        <div className="grid grid-cols-2 gap-2">
          <TextField label="Header name" value={assertion.headerName} onChange={(v) => onChange({ ...assertion, headerName: v })} />
          <TextField
            label="Expected value"
            value={assertion.expectedValue}
            onChange={(v) => onChange({ ...assertion, expectedValue: v })}
          />
          <CaseSensitiveToggle checked={assertion.caseSensitive} onChange={(v) => onChange({ ...assertion, caseSensitive: v })} />
        </div>
      );

    case "header_contains":
      return (
        <div className="grid grid-cols-2 gap-2">
          <TextField label="Header name" value={assertion.headerName} onChange={(v) => onChange({ ...assertion, headerName: v })} />
          <TextField
            label="Expected substring"
            value={assertion.expectedSubstring}
            onChange={(v) => onChange({ ...assertion, expectedSubstring: v })}
          />
          <CaseSensitiveToggle checked={assertion.caseSensitive} onChange={(v) => onChange({ ...assertion, caseSensitive: v })} />
        </div>
      );

    case "body_matches_regex":
      return (
        <div className="grid grid-cols-2 gap-2">
          <TextField label="Pattern" value={assertion.pattern} onChange={(v) => onChange({ ...assertion, pattern: v })} mono />
          <TextField label="Flags" value={assertion.flags} onChange={(v) => onChange({ ...assertion, flags: v })} mono />
        </div>
      );

    case "body_jsonpath_equals":
      return (
        <div className="grid grid-cols-2 gap-2">
          <TextField label="JSONPath" value={assertion.jsonPath} onChange={(v) => onChange({ ...assertion, jsonPath: v })} mono />
          <TextField
            label="Expected value"
            value={assertion.expectedValue}
            onChange={(v) => onChange({ ...assertion, expectedValue: v })}
          />
        </div>
      );

    case "body_jsonpath_matches":
      return (
        <div className="grid grid-cols-3 gap-2">
          <TextField label="JSONPath" value={assertion.jsonPath} onChange={(v) => onChange({ ...assertion, jsonPath: v })} mono />
          <TextField label="Pattern" value={assertion.pattern} onChange={(v) => onChange({ ...assertion, pattern: v })} mono />
          <TextField label="Flags" value={assertion.flags} onChange={(v) => onChange({ ...assertion, flags: v })} mono />
        </div>
      );

    case "body_json_schema":
      return <JsonSchemaField assertion={assertion} onChange={onChange} />;

    case "response_time_under":
      return (
        <TextField
          label="Max response time (ms)"
          type="number"
          value={String(assertion.maxMs)}
          onChange={(v) => onChange({ ...assertion, maxMs: Number(v) || 0 })}
        />
      );
  }
}

function TextField({
  label,
  value,
  onChange,
  mono,
  type = "text"
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  mono?: boolean;
  type?: "text" | "number";
}) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block text-slate-500 dark:text-slate-400">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${INPUT_CLASS} ${mono ? "font-mono" : ""}`}
      />
    </label>
  );
}

function CaseSensitiveToggle({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="col-span-2 flex items-center gap-2 text-xs">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 rounded border-slate-300"
      />
      Case sensitive
    </label>
  );
}

function JsonSchemaField({
  assertion,
  onChange
}: {
  assertion: Extract<Assertion, { type: "body_json_schema" }>;
  onChange: (next: Assertion) => void;
}) {
  const [text, setText] = useState(() => JSON.stringify(assertion.schema, null, 2));
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setText(JSON.stringify(assertion.schema, null, 2));
    setInvalid(false);
  }, [assertion.schema]);

  return (
    <label className="block text-xs">
      <span className="mb-1 block text-slate-500 dark:text-slate-400">JSON Schema</span>
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          try {
            const schema = JSON.parse(e.target.value) as Record<string, unknown>;
            setInvalid(false);
            onChange({ ...assertion, schema });
          } catch {
            setInvalid(true);
          }
        }}
        rows={4}
        className={`${INPUT_CLASS} font-mono ${invalid ? "border-red-400 dark:border-red-700" : ""}`}
      />
      {invalid && <span className="mt-1 block text-red-600 dark:text-red-400">Invalid JSON</span>}
    </label>
  );
}
