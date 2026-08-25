const SHORTCUTS: Array<{ keys: string; description: string }> = [
  { keys: "Ctrl/Cmd + Enter", description: "Send the open request" },
  { keys: "Esc", description: "Close the open dialog" },
  { keys: "?", description: "Open this Help page" }
];

const WORKFLOW_STEPS = [
  "Create a project",
  "Define requests (method, URL, headers, body)",
  "Add variables and environments for values that change per request or per deployment",
  "Configure authentication if the API requires login",
  "Provide a valid response example on a request",
  "Generate or write test cases, then run them",
  "Generate a stress test to measure performance under load",
  "Export or archive a report"
];

export function HelpPage() {
  return (
    <div className="max-w-2xl space-y-8">
      <div>
        <h1 className="text-xl font-semibold">Help</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          A quick reference for finding your way around Veyra.
        </p>
      </div>

      <section className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
        <h2 className="font-medium">Quick start</h2>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-200">
          {WORKFLOW_STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>

      <section className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
        <h2 className="font-medium">Keyboard shortcuts</h2>
        <table className="w-full text-sm">
          <tbody>
            {SHORTCUTS.map((shortcut) => (
              <tr key={shortcut.keys} className="border-t border-slate-100 first:border-t-0 dark:border-slate-900">
                <td className="py-1.5 pr-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                  {shortcut.keys}
                </td>
                <td className="py-1.5 text-slate-700 dark:text-slate-200">{shortcut.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
        <h2 className="font-medium">Where things live</h2>
        <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
          <li>
            <span className="font-medium">Requests</span> — define, organize, and send API calls.
          </li>
          <li>
            <span className="font-medium">Variables / Environments</span> — reusable values referenced
            with <code className="rounded bg-slate-100 px-1 dark:bg-slate-900">$NAME$</code> tokens.
          </li>
          <li>
            <span className="font-medium">Authentication</span> — login/refresh flows, token injection,
            and the cookie jar.
          </li>
          <li>
            <span className="font-medium">Test Cases / Test Runner</span> — assertions against a
            request's response, run individually or in batches.
          </li>
          <li>
            <span className="font-medium">Stress Testing</span> — load/ramp/spike patterns with live
            RPS/latency metrics.
          </li>
          <li>
            <span className="font-medium">Reports / History</span> — export run results, compare runs,
            and track performance trends over time.
          </li>
          <li>
            <span className="font-medium">Settings</span> — per-project defaults: timeouts, TLS
            verification, default headers, and export format.
          </li>
        </ul>
      </section>

      <p className="text-sm text-slate-500 dark:text-slate-400">
        Every editable field autosaves a moment after you stop typing — there is no separate save
        button anywhere in Veyra.
      </p>
    </div>
  );
}
