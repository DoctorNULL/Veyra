import { Button } from "./Button";

interface StringListEditorProps {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
}

/** Editor for a flat list of plain string values — a variable's value pool. */
export function StringListEditor({ values, onChange, placeholder = "Value" }: StringListEditorProps) {
  const update = (index: number, value: string) => onChange(values.map((v, i) => (i === index ? value : v)));
  const remove = (index: number) => onChange(values.filter((_, i) => i !== index));

  return (
    <div className="space-y-2">
      {values.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">No values yet.</p>}
      {values.map((value, index) => (
        <div key={index} className="flex items-center gap-2">
          <input
            value={value}
            placeholder={placeholder}
            onChange={(event) => update(index, event.target.value)}
            className="flex-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <Button
            variant="ghost"
            onClick={() => remove(index)}
            aria-label={`Remove value ${index + 1}`}
            className="shrink-0 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950"
          >
            ✕
          </Button>
        </div>
      ))}
      <Button onClick={() => onChange([...values, ""])}>Add value</Button>
    </div>
  );
}
