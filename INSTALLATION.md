# Installing Veyra

## Requirements

- Node.js >= 18.18 (npm ships with it)

Veyra does not require Docker, a database server, or any cloud account.

## Install

From the repository root:

```bash
install/install.sh          # macOS/Linux
```

```bat
install\install.bat         :: Windows
```

The installer will:

1. Verify Node.js and npm are installed and meet the minimum version.
2. Run `npm install` (installs both the `backend` and `frontend` workspaces).
3. Create the `projects/`, `reports/`, and `logs/` directories if missing.
4. Create `config/local.json` from `config/default.json` if it doesn't already exist — this is your machine-local, gitignored config override (ports, log level, storage paths).

If any step fails, the installer prints a clear error and stops — it will not leave the project half-configured silently.

## Run

```bash
run/run.sh                  # macOS/Linux
```

```bat
run\run.bat                 :: Windows
```

This starts the backend and frontend together. By default:

- Backend: `http://127.0.0.1:4310`
- Frontend: `http://127.0.0.1:5310`

Open the frontend URL in your browser. Press Ctrl+C in the terminal to stop both.

## Changing Ports

Three configurable ports: backend, frontend, and the optional mock API server (`mockServer.port`,
default `4320`, used by `npm run dev:full` and `npm run mock-server -w backend`). No source code
edit is ever required. In order of precedence (highest first):

1. **Environment variable** — `VEYRA_BACKEND_PORT`, `VEYRA_FRONTEND_PORT`, `VEYRA_MOCK_PORT`.
2. **`.env`** at the repository root — copy `.env.example` to `.env` and edit it (gitignored).
3. **`config/local.json`** — edit `backend.port` / `frontend.port` / `mockServer.port` directly.
4. **`config/default.json`** — the checked-in fallback.

Restart `run/run.*` after changing any of these. Before starting, Veyra validates the configured
ports and checks each one for a conflict; if a port is already in use it prints exactly which one
and how to change it, rather than starting anyway or crashing with a raw stack trace.

## Troubleshooting

- **"Node.js is not installed"** — install Node.js 18.18+ from https://nodejs.org, then re-run the installer.
- **"Dependencies are not installed yet"** when running `run/run.*` — run the installer first.
- **"Port conflict detected"** — the message names exactly which service/port; free it, or set the
  matching `VEYRA_*_PORT` variable (env var, `.env`, or `config/local.json`) to a different port.
