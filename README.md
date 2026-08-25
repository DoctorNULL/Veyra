# Veyra

Veyra is a local-first API testing and performance platform. It runs entirely on your machine — no cloud service required — and helps you define APIs, manage environments and authentication, automatically generate functional and negative test cases, execute tests, measure performance, run stress tests, and export professional reports.

> **Status**: Phases 1–3 are complete — architecture/skeleton, full project management (create, rename, duplicate, delete, import/export with secret redaction), and the API request engine (request/category CRUD, headers/params/body editing, and a real HTTP execution engine with DNS/connection/TLS/timeout error classification). Remaining feature work (variables, authentication, test generation, stress testing, reporting) lands in the phases that follow — see [ARCHITECTURE.md](ARCHITECTURE.md).

## Quick Start

```bash
# 1. Install
install/install.sh          # macOS/Linux
install\install.bat         # Windows

# 2. Run
run/run.sh                  # macOS/Linux
run\run.bat                 # Windows

# 3. Clean Source Code (Optional)
cleanup-source.bat
```

This starts both the backend API (default `http://127.0.0.1:4310`) and the frontend UI (default `http://127.0.0.1:5310`) with a single command. Open the frontend URL in your browser.

## Requirements

- Node.js >= 18.18 (includes npm)

## Project Structure

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full layout and design rationale.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — system design and directory layout
- [INSTALLATION.md](INSTALLATION.md) — installation details and troubleshooting
- [USER_GUIDE.md](USER_GUIDE.md) — how to use Veyra
- [DEVELOPMENT.md](DEVELOPMENT.md) — contributing and local development workflow
- [Feature-List.md](Feature-List.md) — list down all features included
