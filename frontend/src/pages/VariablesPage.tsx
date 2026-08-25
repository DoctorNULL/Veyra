import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/Button";
import { Modal } from "../components/Modal";
import { TextField } from "../components/TextField";
import { VariableCard } from "../components/VariableCard";
import { useActiveProject } from "../stores/projectStore";
import { useVariablesStore } from "../stores/variablesStore";
import { toast } from "../stores/toastStore";

export function VariablesPage() {
  const activeProject = useActiveProject();
  const { variables, loading, error, load, createVariable } = useVariablesStore();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (activeProject) {
      void load(activeProject.slug);
    }
  }, [activeProject?.slug, load]);

  if (!activeProject) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <p className="font-medium">No project open</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Open a project to define variables.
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
    setBusy(true);
    try {
      await createVariable({ name, source: { type: "list", values: [] }, environmentOverrides: {} });
      toast.success(`Created $${name}$`);
      setCreating(false);
      setName("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create variable");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Variables</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Reference a variable anywhere with <code>$NAME$</code> — in the URL, headers, query, path, or
            body. Each use of a value-list variable picks one value at random.
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}>
          New variable
        </Button>
      </header>

      {error && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {error}
        </div>
      )}

      {loading && variables.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading variables…</p>
      ) : variables.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
          <p className="font-medium">No variables yet</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create one to reuse values across requests, or generate random data on each send.
          </p>
          <Button variant="primary" className="mt-4" onClick={() => setCreating(true)}>
            New variable
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {variables.map((variable) => (
            <VariableCard key={variable.id} variable={variable} />
          ))}
        </div>
      )}

      <Modal
        open={creating}
        title="New variable"
        onClose={() => setCreating(false)}
        footer={
          <>
            <Button onClick={() => setCreating(false)}>Cancel</Button>
            <Button variant="primary" disabled={busy || !name.trim()} onClick={handleCreate}>
              {busy ? "Creating…" : "Create"}
            </Button>
          </>
        }
      >
        <TextField
          label="Name"
          value={name}
          placeholder="USERNAME"
          onChange={(event) => setName(event.target.value)}
        />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Letters, numbers, and underscores only. Reference it as <code>${name || "NAME"}$</code>.
        </p>
      </Modal>
    </div>
  );
}
