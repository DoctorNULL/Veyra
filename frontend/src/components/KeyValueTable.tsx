import { Button } from "./Button";

interface Row {
  id: string;
  name: string;
  value: string;
  enabled: boolean;
}

interface KeyValueTableProps<T extends Row> {
  rows: T[];
  onChange: (rows: T[]) => void;
  createRow: () => T;
  namePlaceholder?: string;
  valuePlaceholder?: string;
  addLabel?: string;
}

const CELL_INPUT_CLASS =
  "w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950";

/** A generic enabled/name/value row editor, shared by headers and query params. */
export function KeyValueTable<T extends Row>({
  rows,
  onChange,
  createRow,
  namePlaceholder = "Name",
  valuePlaceholder = "Value",
  addLabel = "Add"
}: KeyValueTableProps<T>) {
  const update = (id: string, patch: Partial<Row>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  const remove = (id: string) => onChange(rows.filter((row) => row.id !== id));

  return (
    <div className="space-y-2">
      {rows.length === 0 && (
        <p className="text-sm text-slate-500 dark:text-slate-400">None yet.</p>
      )}
      {rows.map((row) => (
        <div key={row.id} className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={row.enabled}
            onChange={(event) => update(row.id, { enabled: event.target.checked })}
            aria-label={`Enable ${row.name || "row"}`}
            className="h-4 w-4 shrink-0 accent-veyra-600"
          />
          <input
            value={row.name}
            placeholder={namePlaceholder}
            onChange={(event) => update(row.id, { name: event.target.value })}
            className={CELL_INPUT_CLASS}
            aria-label={namePlaceholder}
          />
          <input
            value={row.value}
            placeholder={valuePlaceholder}
            onChange={(event) => update(row.id, { value: event.target.value })}
            className={CELL_INPUT_CLASS}
            aria-label={valuePlaceholder}
          />
          <Button
            variant="ghost"
            onClick={() => remove(row.id)}
            aria-label={`Remove ${row.name || "row"}`}
            className="shrink-0 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950"
          >
            ✕
          </Button>
        </div>
      ))}
      <Button onClick={() => onChange([...rows, createRow()])}>{addLabel}</Button>
    </div>
  );
}
