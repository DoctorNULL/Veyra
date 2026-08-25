import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/Button";
import { useActiveProject } from "../stores/projectStore";
import { useAuthenticationStore } from "../stores/authenticationStore";
import { useRequestsStore } from "../stores/requestsStore";
import { toast } from "../stores/toastStore";
import { useDebouncedCallback } from "../utils/useDebouncedCallback";
import {
  emptyAuthenticationConfig,
  INJECTION_LOCATION_LABELS,
  type AuthenticationConfig,
  type Cookie,
  type CreateCookieInput,
  type InjectionLocation,
  type SameSite
} from "../models/authentication";

export function AuthenticationPage() {
  const activeProject = useActiveProject();
  const {
    config,
    cookies,
    loading,
    error,
    load,
    saveConfig,
    clearConfig,
    createCookie,
    updateCookie,
    removeCookie,
    clearCookiesByDomain,
    clearCookies
  } = useAuthenticationStore();
  const { requests, load: loadRequests } = useRequestsStore();
  const [draft, setDraft] = useState<AuthenticationConfig>(config ?? emptyAuthenticationConfig());
  const draftRef = useRef(draft);
  const debouncedSave = useDebouncedCallback((next: AuthenticationConfig) => {
    saveConfig(next).catch((err) => {
      toast.error(err instanceof Error ? err.message : "Could not save authentication settings");
    });
  }, 500);

  useEffect(() => {
    if (activeProject) {
      void load(activeProject.slug);
      void loadRequests(activeProject.slug);
    }
  }, [activeProject?.slug, load, loadRequests]);

  useEffect(() => {
    const next = config ?? emptyAuthenticationConfig();
    draftRef.current = next;
    setDraft(next);
  }, [config]);

  if (!activeProject) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <p className="font-medium">No project open</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Open a project to configure authentication.
        </p>
        <Link
          to="/projects"
          className="mt-4 inline-block rounded-md bg-veyra-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-veyra-700"
        >
          Go to Projects
        </Link>
      </div>
    );
  }

  const update = (patch: Partial<AuthenticationConfig>) => {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    setDraft(next);
    debouncedSave(next);
  };

  const handleClear = async () => {
    if (!window.confirm("Clear the authentication configuration?")) return;
    try {
      await clearConfig();
      toast.success("Authentication configuration cleared");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not clear configuration");
    }
  };

  const handleRemoveCookie = async (id: string, name: string) => {
    try {
      await removeCookie(id);
      toast.success(`Removed "${name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove cookie");
    }
  };

  const handleClearDomain = async (domain: string) => {
    if (!window.confirm(`Clear all cookies for "${domain}"?`)) return;
    try {
      await clearCookiesByDomain(domain);
      toast.success(`Cleared cookies for "${domain}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not clear cookies");
    }
  };

  const handleClearCookies = async () => {
    if (!window.confirm("Clear every captured cookie?")) return;
    try {
      await clearCookies();
      toast.success("Cookie jar cleared");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not clear cookies");
    }
  };

  // Group cookies by domain for the domain-grouped view (Phase 12).
  const cookiesByDomain = cookies.reduce<Record<string, Cookie[]>>((acc, cookie) => {
    const group = acc[cookie.domain] ?? [];
    return { ...acc, [cookie.domain]: [...group, cookie] };
  }, {});

  return (
    <div className="max-w-2xl">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Authentication</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Designate a login request (and optionally a refresh and fallback request) — Veyra injects the
          resulting token into every request (as a header, query parameter, or body field) and, on a 401 or a
          configured keyword in the response, retries once after re-authenticating.
        </p>
      </header>

      {error && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {error}
        </div>
      )}

      {loading && !config ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading…</p>
      ) : (
        <div className="space-y-6">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => update({ enabled: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300"
            />
            Enable authentication
          </label>

          {requests.length === 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No requests yet — create a login request on the Requests page first.
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <RequestSelect
              label="Login request"
              value={draft.loginRequestId}
              requests={requests}
              onChange={(id) => update({ loginRequestId: id })}
            />
            <RequestSelect
              label="Refresh request (optional)"
              value={draft.refreshRequestId}
              requests={requests}
              onChange={(id) => update({ refreshRequestId: id })}
            />
            <RequestSelect
              label="Fallback login (optional)"
              value={draft.fallbackLoginRequestId}
              requests={requests}
              onChange={(id) => update({ fallbackLoginRequestId: id })}
            />
          </div>

          <Field label="Token variable name">
            <input
              type="text"
              value={draft.tokenVariableName}
              onChange={(e) => update({ tokenVariableName: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Inject via">
              <select
                value={draft.injectionLocation}
                onChange={(e) => update({ injectionLocation: e.target.value as InjectionLocation })}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {(Object.keys(INJECTION_LOCATION_LABELS) as InjectionLocation[]).map((location) => (
                  <option key={location} value={location}>
                    {INJECTION_LOCATION_LABELS[location]}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={
                draft.injectionLocation === "header"
                  ? "Header name"
                  : draft.injectionLocation === "queryParam"
                    ? "Query parameter name"
                    : "Body field name"
              }
            >
              <input
                type="text"
                value={draft.injectionName}
                onChange={(e) => update({ injectionName: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </Field>
            <Field label="Value template">
              <input
                type="text"
                value={draft.injectionValueTemplate}
                onChange={(e) => update({ injectionValueTemplate: e.target.value })}
                placeholder="Bearer $ACCESS_TOKEN$"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </Field>
          </div>
          {draft.injectionLocation === "body" && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Applies to JSON and form bodies only — a raw or empty body has no field to set.
            </p>
          )}

          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={draft.refreshOn401}
              onChange={(e) => update({ refreshOn401: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300"
            />
            Reauthenticate on a 401 response
          </label>

          <Field label="Reauthenticate when the response body contains (optional)">
            <input
              type="text"
              value={draft.reauthTriggerKeyword ?? ""}
              onChange={(e) => update({ reauthTriggerKeyword: e.target.value || null })}
              placeholder="Expired"
              className="w-full max-w-xs rounded-md border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </Field>

          {config && (
            <Button variant="secondary" onClick={handleClear}>
              Clear configuration
            </Button>
          )}
        </div>
      )}

      {/* Cookie Jar — Phase 12: domain-grouped, add/edit, per-domain clear */}
      <section className="mt-10">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Cookie jar</h2>
          {cookies.length > 0 && (
            <Button variant="secondary" onClick={handleClearCookies}>
              Clear all
            </Button>
          )}
        </div>

        {cookies.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No cookies captured yet — a `Set-Cookie` response header populates this automatically.
          </p>
        ) : (
          <div className="space-y-4">
            {Object.entries(cookiesByDomain).map(([domain, domainCookies]) => (
              <div key={domain} className="rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
                  <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {domain}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleClearDomain(domain)}
                    className="text-xs text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                  >
                    Clear domain
                  </button>
                </div>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="text-xs uppercase text-slate-500 dark:text-slate-400">
                      <th className="px-3 pb-2 pt-2">Name</th>
                      <th className="pb-2 pt-2">Path</th>
                      <th className="pb-2 pt-2">SameSite</th>
                      <th className="pb-2 pt-2">Expires</th>
                      <th className="pb-2 pt-2">Flags</th>
                      <th className="pb-2 pt-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {domainCookies.map((cookie) => (
                      <EditableCookieRow
                        key={cookie.id}
                        cookie={cookie}
                        onUpdate={(patch) =>
                          updateCookie(cookie.id, patch).catch((err) =>
                            toast.error(err instanceof Error ? err.message : "Could not update cookie")
                          )
                        }
                        onRemove={() => handleRemoveCookie(cookie.id, cookie.name)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}

        {/* Add cookie form */}
        <AddCookieForm
          onAdd={(input) =>
            createCookie(input)
              .then(() => toast.success(`Added cookie "${input.name}"`))
              .catch((err) => toast.error(err instanceof Error ? err.message : "Could not add cookie"))
          }
        />
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helper components
// ---------------------------------------------------------------------------

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
    </label>
  );
}

function RequestSelect({
  label,
  value,
  requests,
  onChange
}: {
  label: string;
  value: string | null;
  requests: Array<{ id: string; name: string }>;
  onChange: (id: string | null) => void;
}) {
  return (
    <Field label={label}>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
      >
        <option value="">None</option>
        {requests.map((request) => (
          <option key={request.id} value={request.id}>
            {request.name}
          </option>
        ))}
      </select>
    </Field>
  );
}

/**
 * One row in the cookie table. Normally shows read-only columns; clicking the
 * name enters an inline-edit mode (value field becomes editable). Saving is
 * debounced — the row blurs to commit.
 */
function EditableCookieRow({
  cookie,
  onUpdate,
  onRemove
}: {
  cookie: Cookie;
  onUpdate: (patch: Partial<Omit<Cookie, "id" | "createdAt" | "updatedAt">>) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [localValue, setLocalValue] = useState(cookie.value);
  const debouncedUpdate = useDebouncedCallback(
    (v: string) => onUpdate({ value: v }),
    500
  );

  // Reset if another part of the UI refreshes the cookie.
  useEffect(() => setLocalValue(cookie.value), [cookie.value]);

  const flags = [
    cookie.secure ? "Secure" : null,
    cookie.httpOnly ? "HttpOnly" : null,
    cookie.hostOnly ? "HostOnly" : null
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <tr className="border-t border-slate-100 dark:border-slate-800">
      <td className="px-3 py-1.5">
        {editing ? (
          <input
            autoFocus
            value={localValue}
            onChange={(e) => {
              setLocalValue(e.target.value);
              debouncedUpdate(e.target.value);
            }}
            onBlur={() => setEditing(false)}
            className="w-full rounded border border-veyra-400 px-1.5 py-0.5 font-mono text-xs outline-none focus:ring-1 focus:ring-veyra-500"
            aria-label={`Edit value of ${cookie.name}`}
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            title="Click to edit value"
            className="w-full text-left font-mono text-xs hover:text-veyra-600 dark:hover:text-veyra-400"
          >
            {cookie.name}
          </button>
        )}
      </td>
      <td className="py-1.5 text-xs">{cookie.path}</td>
      <td className="py-1.5 text-xs">{cookie.sameSite ?? "—"}</td>
      <td className="py-1.5 text-xs">
        {cookie.expiresAt ? new Date(cookie.expiresAt).toLocaleString() : "Session"}
      </td>
      <td className="py-1.5 text-xs text-slate-500 dark:text-slate-400">{flags || "—"}</td>
      <td className="py-1.5 pr-3 text-right">
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${cookie.name}`}
          className="text-slate-400 hover:text-red-600 dark:hover:text-red-400"
        >
          ✕
        </button>
      </td>
    </tr>
  );
}

/** Collapsed "Add cookie" form — expands on click. */
function AddCookieForm({ onAdd }: { onAdd: (input: CreateCookieInput) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [domain, setDomain] = useState("");
  const [path, setPath] = useState("/");
  const [sameSite, setSameSite] = useState<SameSite | "">("");
  const [secure, setSecure] = useState(false);
  const [httpOnly, setHttpOnly] = useState(false);

  const reset = () => {
    setName(""); setValue(""); setDomain(""); setPath("/");
    setSameSite(""); setSecure(false); setHttpOnly(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !domain.trim()) return;
    onAdd({
      name: name.trim(),
      value,
      domain: domain.trim(),
      path: path.trim() || "/",
      expiresAt: null,
      secure,
      httpOnly,
      sameSite: sameSite || null,
      priority: null,
      hostOnly: false
    });
    reset();
    setOpen(false);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 text-sm text-veyra-600 hover:underline dark:text-veyra-400"
      >
        + Add cookie manually
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-700"
    >
      <p className="text-sm font-medium">Add cookie</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name *">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </Field>
        <Field label="Value">
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </Field>
        <Field label="Domain *">
          <input
            required
            value={domain}
            placeholder="api.example.com"
            onChange={(e) => setDomain(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </Field>
        <Field label="Path">
          <input
            value={path}
            onChange={(e) => setPath(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </Field>
        <Field label="SameSite">
          <select
            value={sameSite}
            onChange={(e) => setSameSite(e.target.value as SameSite | "")}
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">None / unset</option>
            <option value="Strict">Strict</option>
            <option value="Lax">Lax</option>
            <option value="None">None</option>
          </select>
        </Field>
      </div>
      <div className="flex gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={secure} onChange={(e) => setSecure(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
          Secure
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={httpOnly} onChange={(e) => setHttpOnly(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
          HttpOnly
        </label>
      </div>
      <div className="flex gap-2">
        <Button variant="primary" type="submit">Add</Button>
        <Button variant="secondary" type="button" onClick={() => { reset(); setOpen(false); }}>Cancel</Button>
      </div>
    </form>
  );
}
