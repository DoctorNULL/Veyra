# Veyra User Guide

> Covers everything implemented through Phase 10. See `PHASE_ROADMAP.md` for what each phase added.

## Getting Started

1. Install and run Veyra — see [INSTALLATION.md](INSTALLATION.md).
2. Open the frontend URL shown in the terminal (default `http://127.0.0.1:5310`).
3. You'll see the Veyra shell: a left-hand navigation (Projects, Requests, Variables, Environments,
   Authentication, Test Cases, Test Runner, Stress Testing, Reports, History, Settings, Help), a
   backend connection indicator, and a dark mode toggle in the header. On a narrow screen the
   navigation collapses behind a menu button (☰) in the header.
4. Press **?** anywhere in the app (outside a text field) to jump to the in-app Help page, which has
   a quick-start guide and the full keyboard shortcut list.

Every editable field across the app autosaves a moment after you stop typing — there is no manual
save button anywhere in Veyra.

## Projects

- **Create** — "New project" on the Projects page; only a name is required.
- **Open** — click "Open" on a project card to make it the active project. The active project is
  shown in the header and remembered across restarts.
- **Rename** — updates the display name only; the folder on disk keeps its original name.
- **Duplicate** — creates an independent copy (name, requests, variables, everything) under a new
  folder.
- **Delete** — permanently removes the project's folder from disk, including its stress/test run
  history and archived reports. This cannot be undone.
- **Export** — downloads a portable `<project>.veyra.json` file. Credentials are stripped by default;
  including them requires an explicit, separately-confirmed choice.
- **Import** — pick a previously exported `.veyra.json` file to load it as a new project.

Each project lives in its own folder under `projects/<slug>/`, so you can inspect, back up, or
version-control it directly.

## Requests

Open a project, then go to **Requests**.

- **Organize** — group requests into categories (left sidebar). Deleting a category un-categorizes
  its requests rather than deleting them. Use the search box at the top of the sidebar to filter
  requests by name.
- **Define** — name, HTTP method, base URL, and route. A `{name}` placeholder typed into the route
  (e.g. `/users/{id}`) automatically creates a matching path parameter.
- **Params tab** — path parameter values, and query parameters (each individually enabled/disabled).
- **Headers tab** — request-specific headers. These override a project's default headers (Settings
  page) of the same name.
- **Body tab** — None, JSON, Form URL Encoded, Multipart Form (text fields), or Raw (with a custom
  content type).
- **Example tab** — a known-valid response (status, content type, body) that auto-test generation
  learns from.
- **Settings tab** — description, category, expected response time, computational power (Low/Mid/High),
  and a safety classification (Safe / Potentially Destructive / Destructive) that gates which
  generated tests can run unattended.
- **Send** — executes the request for real and shows the response: status, timing, size, headers,
  and body. Press **Ctrl+Enter** (or **Cmd+Enter** on macOS) to send without touching the mouse. A
  failed connection, DNS lookup, TLS handshake, or timeout is shown as a specific error, never a crash.

## Variables, Environments & Extraction

- **Variables** hold either a static pool of values or a random generator (integer, float, string,
  uuid, email, username, boolean, date, phone, ip).
- **Environments** override a variable's pool per deployment (e.g. staging vs. production); activate
  one from the Environments page.
- Reference a variable anywhere in a request (URL, headers, body, params) with `$NAME$` tokens. The
  same token used twice in one request always resolves to the same value.
- **Extraction rules** on a request capture a value from its response (via JSONPath) and save it as
  a variable automatically on every send — the basis for manual request chaining (e.g. send a Login
  request, capture a token, reference it in the next request).

## Authentication

Configure on the **Authentication** page.

- Designate existing requests as **Login**, **Refresh**, and **Fallback login** — each reuses its own
  extraction rule to capture a token variable.
- Choose where the token is injected: header, query parameter, or body field, with a template like
  `Bearer $ACCESS_TOKEN$`.
- Reauthentication triggers on an HTTP 401 and/or a configurable keyword in the response body.
  Strategy order is refresh → login → fallback (skipping any unset one), retrying the original
  request once on success.
- The **cookie jar** captures every `Set-Cookie` and replays matching cookies on later requests to
  the same host/path — manageable (list, delete one, clear all) right on this page.

## Test Cases & Test Runner

- **Test Cases** page: generate a default test case from a request's valid response example (status
  check, content-type check, and a shallow inferred JSON Schema check), or write one manually from
  the built-in assertion library (status code, header equals/contains, body regex, body JSONPath,
  body JSON Schema, response time).
- **Test Runner** page: select any set of enabled test cases and run them together — a request shared
  by several test cases is only dispatched once. See pass/fail per assertion, and browse/drill into
  past run history.

## Stress Testing

On the **Stress Testing** page, define a load pattern against a request:

- **Constant** — fixed concurrency for a duration (a "soak" test is just a constant pattern held for
  a long duration).
- **Ramp** — concurrency climbs from a start to an end value over time.
- **Spike** — a short burst above a baseline concurrency.

Start a run to watch live RPS and p95 latency update over Server-Sent Events, with a running request
count and error rate. Stop a run early at any time. Set alert rules (max error rate %, max p99
latency ms) to flag a completed run automatically. After a run finishes, see the full summary
(p50/p95/p99, RPS average, errors) and a latency-distribution histogram.

## Reports

On the **Reports** page, export any past test or stress run as:

- **HTML** — a styled, print-ready report. Open it and use your browser's Print → Save as PDF for a
  PDF copy.
- **JSON** — the full run detail, including every raw per-request result for a stress run.
- **CSV** — one row per result.
- **JUnit XML** — test runs only, for CI/CD integration.

**Archive** a report to save a permanent copy under `reports/<project-slug>/`, browsable from the
Archived Reports table below. The format the Archive button uses defaults to your project's
**default export format** (Settings page).

## History

The **History** page tracks performance and results over time:

- **Test run comparison** — check any two past test runs to see their pass/fail counts side by side.
- **Stress trend** — pick a stress config to see its RPS-average / p95-latency trend chart across all
  its past runs, with a badge if the latest run's p99 latency regressed more than 10% versus the run
  before it.
- **Stress run comparison** — pick any two of a config's runs to compare full stats (RPS, p50/p95/p99,
  errors, max concurrency) side by side.

## Settings

Per-project preferences on the **Settings** page — all autosave:

- Request timeout and default expected response time.
- Follow redirects / verify TLS certificates.
- Default headers, merged under every request's own headers.
- Default export format, used to pre-select the Reports page's Archive action.

## Keyboard Shortcuts

| Keys | Action |
|---|---|
| `Ctrl`/`Cmd` + `Enter` | Send the open request |
| `Esc` | Close the open dialog |
| `?` | Open the Help page |

The full list is also always available on the in-app **Help** page.

## Planned Workflow

```text
Create Project → Define API → Configure Authentication → Define Variables →
Provide Valid Response Example → Generate Tests → Run Tests → Analyze Results →
Generate Report → (optionally) Generate Stress Test → Analyze Performance
```
