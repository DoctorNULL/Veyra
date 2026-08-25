import { TextField } from "./TextField";
import { RANDOM_GENERATOR_LABELS } from "../models/variable";
import type { RandomConfig, RandomGenerator } from "../models/variable";

interface RandomConfigEditorProps {
  generator: RandomGenerator;
  config: RandomConfig;
  onGeneratorChange: (generator: RandomGenerator) => void;
  onConfigChange: (config: RandomConfig) => void;
}

const GENERATORS = Object.keys(RANDOM_GENERATOR_LABELS) as RandomGenerator[];

export function RandomConfigEditor({
  generator,
  config,
  onGeneratorChange,
  onConfigChange
}: RandomConfigEditorProps) {
  const numberField = (key: "min" | "max" | "decimals" | "length", label: string, defaultValue: number) => (
    <TextField
      label={label}
      type="number"
      value={config[key] ?? defaultValue}
      onChange={(event) => onConfigChange({ ...config, [key]: Number(event.target.value) })}
    />
  );

  return (
    <div className="space-y-3">
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Type</label>
        <select
          value={generator}
          onChange={(event) => onGeneratorChange(event.target.value as RandomGenerator)}
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
        >
          {GENERATORS.map((g) => (
            <option key={g} value={g}>
              {RANDOM_GENERATOR_LABELS[g]}
            </option>
          ))}
        </select>
      </div>

      {generator === "integer" && (
        <div className="flex gap-3">
          {numberField("min", "Min", 1)}
          {numberField("max", "Max", 1000)}
        </div>
      )}

      {generator === "float" && (
        <div className="flex gap-3">
          {numberField("min", "Min", 0)}
          {numberField("max", "Max", 1000)}
          {numberField("decimals", "Decimals", 2)}
        </div>
      )}

      {generator === "string" && <div className="flex gap-3">{numberField("length", "Length", 10)}</div>}

      {generator === "date" && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Defaults to a random date within the last two years.
        </p>
      )}

      {["uuid", "email", "username", "boolean", "phone", "ip"].includes(generator) && (
        <p className="text-xs text-slate-500 dark:text-slate-400">No configuration needed.</p>
      )}
    </div>
  );
}
