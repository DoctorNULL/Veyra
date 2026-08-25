import { ASSERTION_TYPE_LABELS } from "../models/testCase";
import type { AssertionOutcome } from "../models/testRun";

interface AssertionResultsListProps {
  outcomes: AssertionOutcome[];
}

/** Mirrors ResponsePane's "Extraction"/"Auth" section styling — same ✓/✕ glyph list convention. */
export function AssertionResultsList({ outcomes }: AssertionResultsListProps) {
  if (outcomes.length === 0) {
    return <p className="text-xs text-slate-500 dark:text-slate-400">No assertions configured.</p>;
  }

  return (
    <ul className="space-y-1 text-xs">
      {outcomes.map((outcome) => (
        <li key={outcome.assertionId} className="flex items-start gap-1.5">
          {outcome.passed ? (
            <span className="text-emerald-600 dark:text-emerald-400">✓</span>
          ) : (
            <span className="text-red-600 dark:text-red-400">✕</span>
          )}
          <span className="font-mono">{ASSERTION_TYPE_LABELS[outcome.type] ?? outcome.type}</span>
          {outcome.message && <span className="text-slate-500 dark:text-slate-400">— {outcome.message}</span>}
        </li>
      ))}
    </ul>
  );
}
