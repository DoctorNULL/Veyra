import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/Button";
import { StringListEditor } from "../components/StringListEditor";
import { useActiveProject } from "../stores/projectStore";
import { useVariablesStore } from "../stores/variablesStore";
import { toast } from "../stores/toastStore";
import { useDebouncedCallback } from "../utils/useDebouncedCallback";

export function EnvironmentsPage() {
  const activeProject = useActiveProject();
  const {
    environments,
    variables,
    activeEnvironmentId,
    loading,
    error,
    load,
    createEnvironment,
    renameEnvironment,
    deleteEnvironment,
    setActiveEnvironment,
    setVariableOverride,
    updateEnvironmentTls
  } = useVariablesStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (activeProject) {
      void load(activeProject.slug);
    }
  }, [activeProject?.slug, load]);

  useEffect(() => {
    if (!selectedId && environments.length > 0) {
      setSelectedId(activeEnvironmentId ?? environments[0].id);
    }
  }, [environments, activeEnvironmentId, selectedId]);

  if (!activeProject) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <p className="font-medium">No project open</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Open a project to configure environments.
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

  const handleCreate = async () => {
    const name = window.prompt("Environment name (e.g. Development, Staging, Production)");
    if (!name?.trim()) return;
    try {
      const created = await createEnvironment(name.trim());
      setSelectedId(created.id);
      toast.success(`Created "${created.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create environment");
    }
  };

  const handleRename = async (id: string, currentName: string) => {
    const name = window.prompt("Rename environment", currentName);
    if (!name?.trim() || name === currentName) return;
    try {
      await renameEnvironment(id, name.trim());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not rename environment");
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}"? This removes its overrides from every variable.`)) return;
    try {
      await deleteEnvironment(id);
      if (selectedId === id) setSelectedId(null);
      toast.success(`Deleted "${name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete environment");
    }
  };

  const handleActivate = async (id: string | null) => {
    try {
      await setActiveEnvironment(id);
      toast.success(id ? "Environment activated" : "No environment active");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not switch environment");
    }
  };

  const selected = environments.find((e) => e.id === selectedId) ?? null;

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Environments</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Each environment can override specific variables — e.g. <code>$BASE_URL$</code> pointing at a
            different host per environment. The active environment applies to every Send.
          </p>
        </div>
        <Button variant="primary" onClick={handleCreate}>
          New environment
        </Button>
      </header>

      {error && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {error}
        </div>
      )}

      {loading && environments.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading environments…</p>
      ) : environments.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
          <p className="font-medium">No environments yet</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create Development, Staging, or Production to override variables per target.
          </p>
          <Button variant="primary" className="mt-4" onClick={handleCreate}>
            New environment
          </Button>
        </div>
      ) : (
        <div className="flex gap-6">
          <div className="w-56 shrink-0 space-y-1">
            <button
              type="button"
              onClick={() => handleActivate(null)}
              className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm ${
                activeEnvironmentId === null
                  ? "bg-veyra-100 font-medium text-veyra-700 dark:bg-veyra-600/20 dark:text-veyra-400"
                  : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-900"
              }`}
            >
              No environment
            </button>
            {environments.map((env) => (
              <div
                key={env.id}
                className={`group flex items-center gap-1 rounded-md px-1 ${
                  selectedId === env.id ? "bg-slate-100 dark:bg-slate-900" : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(env.id)}
                  className="flex-1 truncate px-2 py-2 text-left text-sm"
                >
                  {env.name}
                </button>
                {activeEnvironmentId === env.id && (
                  <span className="shrink-0 rounded-full bg-veyra-100 px-2 py-0.5 text-xs font-medium text-veyra-700 dark:bg-veyra-600/20 dark:text-veyra-400">
                    Active
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleRename(env.id, env.name)}
                  aria-label={`Rename ${env.name}`}
                  className="hidden px-1 text-slate-400 hover:text-veyra-600 group-hover:block"
                >
                  ✎
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(env.id, env.name)}
                  aria-label={`Delete ${env.name}`}
                  className="hidden px-1 text-slate-400 hover:text-red-600 group-hover:block"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          <div className="flex-1">
            {!selected ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Select an environment to edit its variable overrides.
              </p>
            ) : (
              <>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-semibold">{selected.name} overrides</h2>
                  {activeEnvironmentId !== selected.id && (
                    <Button variant="primary" onClick={() => handleActivate(selected.id)}>
                      Set as active
                    </Button>
                  )}
                </div>

                <div className="mb-5 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <label htmlFor={`env-tls-${selected.id}`} className="mb-1 block text-sm font-medium">
                    TLS verification
                  </label>
                  <select
                    id={`env-tls-${selected.id}`}
                    value={selected.verifyTls === null ? "inherit" : selected.verifyTls ? "verify" : "allow"}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateEnvironmentTls(
                        selected.id,
                        v === "inherit" ? null : v === "verify"
                      ).catch((err) =>
                        toast.error(err instanceof Error ? err.message : "Could not update TLS setting")
                      );
                    }}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="inherit">Inherit (from project setting)</option>
                    <option value="verify">Verify certificate</option>
                    <option value="allow">Allow self-signed</option>
                  </select>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Environment override takes precedence over the project setting, but yields to a request-level override.
                  </p>
                </div>

                {variables.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No variables defined yet — create one on the Variables page first.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {variables.map((variable) => (
                      <div
                        key={variable.id}
                        className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                      >
                        <p className="mb-2 font-mono text-sm font-medium">${variable.name}$</p>
                        <OverrideEditor
                          values={variable.environmentOverrides[selected.id] ?? []}
                          onSave={(values) => setVariableOverride(variable.id, selected.id, values)}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Local edit buffer + debounce so typing an override value doesn't call the
 * API on every keystroke — matches the autosave pattern used for requests
 * and variables elsewhere in the app.
 */
function OverrideEditor({ values, onSave }: { values: string[]; onSave: (values: string[]) => void }) {
  const [local, setLocal] = useState(values);
  const debouncedSave = useDebouncedCallback(onSave, 500);

  useEffect(() => {
    setLocal(values);
  }, [values]);

  return (
    <StringListEditor
      values={local}
      placeholder="Override value"
      onChange={(next) => {
        setLocal(next);
        debouncedSave(next);
      }}
    />
  );
}
