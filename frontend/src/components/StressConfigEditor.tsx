import { useEffect, useRef, useState } from "react";
import { Button } from "./Button";
import { toast } from "../stores/toastStore";
import { useDebouncedCallback } from "../utils/useDebouncedCallback";
import {
  soakPreset,
  STRESS_PATTERN_LABELS,
  type StressConfig,
  type StressConfigDraft,
  type StressPattern,
  type StressPatternType
} from "../models/stressTest";

interface StressConfigEditorProps {
  config: StressConfig;
  onSave: (id: string, patch: Partial<StressConfigDraft>) => Promise<void>;
  onDelete: (id: string) => void;
}

const INPUT_CLASS = "w-full rounded-md border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900";

function defaultPatternFor(type: StressPatternType): StressPattern {
  switch (type) {
    case "constant":
      return { type: "constant", concurrency: 5, durationSec: 30 };
    case "ramp":
      return { type: "ramp", startConcurrency: 0, endConcurrency: 20, rampSec: 30, holdSec: 10 };
    case "spike":
      return { type: "spike", baseConcurrency: 2, spikeConcurrency: 30, spikeAtSec: 10, spikeDurationSec: 10, totalDurationSec: 40 };
  }
}

export function StressConfigEditor({ config, onSave, onDelete }: StressConfigEditorProps) {
  const [draft, setDraft] = useState(config);
  const draftRef = useRef(draft);
  const debouncedSave = useDebouncedCallback((next: StressConfig) => {
    const { id, name, requestId, pattern, alertRules } = next;
    onSave(id, { name, requestId, pattern, alertRules }).catch((err) => {
      toast.error(err instanceof Error ? err.message : "Could not save stress config");
    });
  }, 500);

  useEffect(() => {
    draftRef.current = config;
    setDraft(config);
  }, [config]);

  const update = (patch: Partial<StressConfig>) => {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    setDraft(next);
    debouncedSave(next);
  };

  return (
    <div className="space-y-5">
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

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Load pattern</h3>
          <Button variant="secondary" onClick={() => update({ pattern: soakPreset() })}>
            Soak preset
          </Button>
        </div>
        <select
          value={draft.pattern.type}
          onChange={(e) => update({ pattern: defaultPatternFor(e.target.value as StressPatternType) })}
          className="mb-3 rounded-md border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
        >
          {(Object.keys(STRESS_PATTERN_LABELS) as StressPatternType[]).map((type) => (
            <option key={type} value={type}>
              {STRESS_PATTERN_LABELS[type]}
            </option>
          ))}
        </select>
        <PatternFields pattern={draft.pattern} onChange={(pattern) => update({ pattern })} />
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold">Alert rules</h3>
        <div className="grid grid-cols-2 gap-2">
          <NullableNumberField
            label="Max error rate (%)"
            value={draft.alertRules.maxErrorRatePercent}
            onChange={(v) => update({ alertRules: { ...draft.alertRules, maxErrorRatePercent: v } })}
          />
          <NullableNumberField
            label="Max p99 latency (ms)"
            value={draft.alertRules.maxP99LatencyMs}
            onChange={(v) => update({ alertRules: { ...draft.alertRules, maxP99LatencyMs: v } })}
          />
        </div>
      </div>
    </div>
  );
}

function PatternFields({ pattern, onChange }: { pattern: StressPattern; onChange: (pattern: StressPattern) => void }) {
  switch (pattern.type) {
    case "constant":
      return (
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="Concurrency" value={pattern.concurrency} onChange={(v) => onChange({ ...pattern, concurrency: v })} />
          <NumberField label="Duration (s)" value={pattern.durationSec} onChange={(v) => onChange({ ...pattern, durationSec: v })} />
        </div>
      );
    case "ramp":
      return (
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Start concurrency"
            value={pattern.startConcurrency}
            onChange={(v) => onChange({ ...pattern, startConcurrency: v })}
          />
          <NumberField
            label="End concurrency"
            value={pattern.endConcurrency}
            onChange={(v) => onChange({ ...pattern, endConcurrency: v })}
          />
          <NumberField label="Ramp (s)" value={pattern.rampSec} onChange={(v) => onChange({ ...pattern, rampSec: v })} />
          <NumberField label="Hold (s)" value={pattern.holdSec} onChange={(v) => onChange({ ...pattern, holdSec: v })} />
        </div>
      );
    case "spike":
      return (
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Base concurrency"
            value={pattern.baseConcurrency}
            onChange={(v) => onChange({ ...pattern, baseConcurrency: v })}
          />
          <NumberField
            label="Spike concurrency"
            value={pattern.spikeConcurrency}
            onChange={(v) => onChange({ ...pattern, spikeConcurrency: v })}
          />
          <NumberField label="Spike at (s)" value={pattern.spikeAtSec} onChange={(v) => onChange({ ...pattern, spikeAtSec: v })} />
          <NumberField
            label="Spike duration (s)"
            value={pattern.spikeDurationSec}
            onChange={(v) => onChange({ ...pattern, spikeDurationSec: v })}
          />
          <NumberField
            label="Total duration (s)"
            value={pattern.totalDurationSec}
            onChange={(v) => onChange({ ...pattern, totalDurationSec: v })}
          />
        </div>
      );
  }
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block text-slate-500 dark:text-slate-400">{label}</span>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        className={INPUT_CLASS}
      />
    </label>
  );
}

function NullableNumberField({
  label,
  value,
  onChange
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block text-slate-500 dark:text-slate-400">{label}</span>
      <input
        type="number"
        value={value ?? ""}
        placeholder="No limit"
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        className={INPUT_CLASS}
      />
    </label>
  );
}
