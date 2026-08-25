import { useEffect, useState } from "react";
import { Button } from "./Button";
import { StringListEditor } from "./StringListEditor";
import { RandomConfigEditor } from "./RandomConfigEditor";
import { useDebouncedCallback } from "../utils/useDebouncedCallback";
import { useVariablesStore } from "../stores/variablesStore";
import { toast } from "../stores/toastStore";
import type { RandomGenerator, Variable, VariableDraft } from "../models/variable";

function draftFromVariable(variable: Variable): VariableDraft {
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...draft } = variable;
  return draft;
}

export function VariableCard({ variable }: { variable: Variable }) {
  const { saveVariable, deleteVariable } = useVariablesStore();
  const [draft, setDraft] = useState<VariableDraft>(draftFromVariable(variable));
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  useEffect(() => {
    setDraft(draftFromVariable(variable));
  }, [variable.id]);

  const debouncedSave = useDebouncedCallback(async (next: VariableDraft) => {
    setSaveState("saving");
    try {
      await saveVariable(variable.id, next);
      setSaveState("saved");
      setTimeout(() => setSaveState((s) => (s === "saved" ? "idle" : s)), 1500);
    } catch (error) {
      setSaveState("error");
      toast.error(error instanceof Error ? error.message : "Could not save variable");
    }
  }, 500);

  const update = (patch: Partial<VariableDraft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    debouncedSave(next);
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${draft.name}"? Requests referencing $${draft.name}$ will stop resolving it.`)) {
      return;
    }
    try {
      await deleteVariable(variable.id);
      toast.success(`Deleted "${draft.name}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete variable");
    }
  };

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm text-slate-500 dark:text-slate-400">$</span>
            <input
              value={draft.name}
              onChange={(event) => update({ name: event.target.value })}
              className="flex-1 rounded-md border border-transparent bg-transparent px-1 font-mono text-sm font-semibold outline-none hover:border-slate-200 focus:border-veyra-500 focus:bg-white focus:ring-1 focus:ring-veyra-500 dark:hover:border-slate-800 dark:focus:bg-slate-950"
            />
            <span className="font-mono text-sm text-slate-500 dark:text-slate-400">$</span>
          </div>
        </div>
        <SaveIndicator state={saveState} />
        <Button
          variant="ghost"
          onClick={handleDelete}
          className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950"
        >
          Delete
        </Button>
      </div>

      <div className="mt-3 flex gap-1">
        <button
          type="button"
          onClick={() => update({ source: { type: "list", values: [] } })}
          className={`rounded-md px-2.5 py-1 text-xs font-medium ${
            draft.source.type === "list"
              ? "bg-veyra-600 text-white"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          Value list
        </button>
        <button
          type="button"
          onClick={() =>
            update({ source: { type: "random", generator: "uuid" as RandomGenerator, config: {} } })
          }
          className={`rounded-md px-2.5 py-1 text-xs font-medium ${
            draft.source.type === "random"
              ? "bg-veyra-600 text-white"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          Random
        </button>
      </div>

      <div className="mt-3">
        {draft.source.type === "list" ? (
          <StringListEditor
            values={draft.source.values}
            onChange={(values) => update({ source: { type: "list", values } })}
          />
        ) : (
          <RandomConfigEditor
            generator={draft.source.generator}
            config={draft.source.config}
            onGeneratorChange={(generator) =>
              update({ source: { type: "random", generator, config: {} } })
            }
            onConfigChange={(config) =>
              draft.source.type === "random" &&
              update({ source: { type: "random", generator: draft.source.generator, config } })
            }
          />
        )}
      </div>
    </article>
  );
}

function SaveIndicator({ state }: { state: "idle" | "saving" | "saved" | "error" }) {
  if (state === "idle") return null;
  const label = state === "saving" ? "Saving…" : state === "saved" ? "Saved" : "Save failed";
  const color = state === "error" ? "text-red-600 dark:text-red-400" : "text-slate-500 dark:text-slate-400";
  return <span className={`self-center text-xs ${color}`}>{label}</span>;
}
