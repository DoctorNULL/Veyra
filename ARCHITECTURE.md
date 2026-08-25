# Veyra Architecture

## Overview

Veyra is a local-first application made of two processes:

- **backend** — a Node.js/TypeScript/Express API server. Owns all business logic: projects, requests, variables, authentication, cookies, test generation/execution, stress testing, and reporting.
- **frontend** — a React/TypeScript/Vite single-page application. A thin client over the backend API.

Both run on your machine; nothing is sent to a cloud service. Persistence is local-first: human-readable JSON project files plus SQLite for execution history and metadata (see [Persistence](#persistence)).

## Backend Layering

Business logic never lives in controllers. Requests flow:

```text
Route → Controller → Service → Repository / Engine → Storage or external HTTP call
```

- `routes/` — Express routers; map HTTP verbs/paths to controllers only.
- `controllers/` — parse the request, call a service, shape the HTTP response. No business logic.
- `services/` — business logic, orchestration.
- `repositories/` — persistence access (JSON project files, SQLite).
- `models/` — shared TypeScript types/entities.
- `schemas/` — zod validation schemas for requests, responses, and config.
- `middleware/` — cross-cutting Express middleware (error handling, not-found, auth, etc.).
- `authentication/` — login/refresh/token extraction/injection engine.
- `cookies/` — cookie jar implementation.
- `variables/` — variable resolution engine (project/environment/random values).
- `testing/` — automatic test generation and execution engine.
- `stress/` — stress/load/spike/soak testing engine.
- `reporting/` — report generation (HTML/JSON/CSV/JUnit; PDF is the browser's own Print → Save as PDF against the HTML report, not server-rendered).
- `logging/` — structured logging (separate app/test/stress/security streams).
- `utils/` — small stateless helpers.
- `main/` — process bootstrap (`app.ts` builds the Express app, `server.ts` starts it).

## Frontend Layering

- `layouts/` — page chrome (the `AppShell` with navigation and theme toggle).
- `pages/` — one component per top-level nav destination.
- `components/` — shared/reusable UI pieces.
- `services/` — backend API client functions.
- `stores/` — zustand state stores: theme, active project, toasts, and the current project's requests/categories.
- `models/` — shared TypeScript types mirroring backend API shapes.
- `utils/` — small stateless helpers.

## Persistence

- **Project data** (`projects/<slug>/project.json`) — one directory per project, named after a sanitized slug derived from its name. `project.json` holds the container (identity, settings, and typed-but-empty collections for requests, variables, environments, authentication, cookies, and test/stress configs, filled in by later phases). Writes are atomic (write to a temp file, fsync, rename) so a crash mid-save cannot corrupt a project. Human-readable and diff-friendly.
- **Execution history & metadata** (`data/veyra.db`) — SQLite, opened and migrated on startup via `backend/src/repositories/database.ts`. Tables are added by the phases that produce rows worth storing (test run history arrives in Phase 6, stress run/results/metrics history in Phase 7); the connection and migration runner exist from Phase 2 onward.
- **Reports** (`reports/<project-slug>/`) — generated report files (HTML/JSON/CSV/JUnit XML), written by `backend/src/reporting/report.service.ts` (Phase 8) only when a user explicitly archives one — an ad-hoc export/view is generated on the fly and never touches disk. Like `data/veyra.db`, this is derived/history data, not a project's own definitions, so it isn't part of `project.json` and is purged separately when a project is deleted.
- **Logs** (`logs/`) — separate `app.log`, `test.log`, `stress.log`, `security.log` files (pino).

No cloud services, Redis, PostgreSQL, or container orchestration are used or required.

### Path safety

Project names are user-supplied text that becomes a directory name. `backend/src/utils/slug.ts` is the sole boundary between the two: it reduces any name to `[a-z0-9-]`, rejects Windows-reserved device names (`CON`, `NUL`, etc.), and `resolveChildDir` additionally asserts the resolved path is a direct child of the projects directory before any filesystem call — traversal sequences, absolute paths, and drive letters cannot reach the disk (spec Section 50).

### Secrets

`backend/src/utils/redactSecrets.ts` walks a project generically by key name (anything matching `token`, `password`, `secret`, `apiKey`, etc.) rather than by known field paths, so it keeps protecting credentials as later phases add authentication and cookie structures. Exports strip secrets by default; including them is a separate, explicit choice surfaced in the UI with a warning (spec Section 53).

## Requests & the HTTP Execution Engine

Requests and categories live inside `project.json` (`requests[]`, `categories[]`) rather than their own files — `RequestService`/`CategoryService` read the whole project, mutate those arrays, and write back through the repository's existing atomic write.

The engine that actually sends a request is split into two layers so it stays reusable by later phases (Phase 6 test execution, Phase 7 stress testing):

- `services/requestBuilder.service.ts` — pure functions, no I/O: resolves `{name}` path-param placeholders, joins base URL + route + query string into one URL, merges project-default headers under request headers (request wins on a case-insensitive name collision), and turns a body definition into what axios should send (JSON/raw as text, form-urlencoded as `URLSearchParams`, multipart as `FormData`).
- `services/httpExecutor.service.ts` — takes a built request and actually sends it via axios, with `validateStatus: () => true` (a 500 is a completed request, not a thrown error), a response size cap, and reused TLS agents. Every network-level failure is classified into `dns` / `connection` / `tls` / `timeout` / `unknown` / `invalid_url` (spec Section 31) rather than being allowed to throw — the endpoint that calls it always returns HTTP 200 from Veyra's own API, since a failed target request is a *result*, not a bug in Veyra (spec Section 55).

Row-level ids (on headers, query params, path params) are validated as non-empty strings, not UUIDs — they're stable array keys the frontend assigns before a row is ever saved (e.g. `local-<timestamp>-<n>`), not entities needing UUID-strength identity.

Engine tests spin up a throwaway `node:http` server per test (`backend/tests/helpers/testServer.ts`) rather than depending on the internet or a third-party API (spec Section 52).

## Configuration

Three ports are configurable — backend, frontend, and the optional mock API server
(`mockServer.port`) — with no source-code edit ever required (Phase 11). Precedence, highest to
lowest: a real environment variable (`VEYRA_BACKEND_PORT` / `VEYRA_FRONTEND_PORT` /
`VEYRA_MOCK_PORT`) → a root-level `.env` file (gitignored; `.env.example` documents the three keys)
→ `config/local.json` (gitignored, created by the installer) → `config/default.json` (checked into
the repo). `backend/src/config/loadConfig.ts` does the merge and env-var override; `frontend/vite.config.ts`
duplicates the same small logic (it runs standalone, outside the backend workspace, before either
side's TypeScript is built) so the frontend dev server never disagrees with the backend about which
port is which. `.env` parsing is a ~20-line hand-written function (`parseDotEnv`), not the `dotenv`
package — consistent with this codebase's existing preference for a small hand-rolled implementation
over a dependency (`cookieJar.ts`, `randomValues.ts`) for something this size. Config is validated
with a zod schema (`backend/src/config/schema.ts`) so a malformed config fails fast with a clear
error instead of surfacing as a mysterious runtime bug.

`scripts/preflight.mjs` (plain Node, no build step) runs before `concurrently` starts anything: it
resolves the same env-var/`.env`/config-file precedence, probes each port for an existing listener,
and either prints exactly which port is already in use and how to change it (non-zero exit, nothing
started) or prints the URLs about to be used. `main/server.ts` and the standalone mock server both
also attach an `EADDRINUSE` handler as a second line of defense (a port could theoretically be taken
between the preflight check and the actual `listen()` call) — either path fails with one clear line,
never a raw Node stack trace.

## Process Model

`npm run dev` at the root (invoked by `run/run.sh` / `run/run.bat`) runs `scripts/preflight.mjs`
first, then uses `concurrently` to start the backend (`tsx watch`) and frontend (`vite`) as sibling
processes, with Ctrl+C propagated to both for a clean shutdown. `npm run dev:full` does the same but
also starts the mock API server (`backend/tests/helpers/mockAssertionServer.ts`, now bound to its
own configured port instead of an OS-assigned ephemeral one) as a third `concurrently` process — a
convenience for manually exercising Veyra against real HTTP without hand-running two commands. No
per-request child processes are spawned — the backend uses async I/O throughout.

## Build Phases

This structure and skeleton is Phase 1 of the build. See the project's phase breakdown (projects/persistence → request engine → variables → auth/cookies → test generation → execution/reporting → stress engine → dashboard/UX → docs/packaging) — each phase is planned and implemented as a separate increment, verified before the next begins.
