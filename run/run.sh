#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."

if [ ! -d node_modules ]; then
  echo "Dependencies are not installed yet. Run 'install/install.sh' first."
  exit 1
fi

echo "Starting Veyra (backend + frontend)... press Ctrl+C to stop."
echo "(Ports come from .env / VEYRA_*_PORT env vars / config/local.json / config/default.json, in that order.)"

if [ -d "backend/src" ]; then
  npm run dev &
else
  npm run start &
fi
DEV_PID=$!

cleanup() {
  if kill -0 "$DEV_PID" 2>/dev/null; then
    if command -v taskkill >/dev/null 2>&1; then
      # On Windows (Git Bash/MSYS), POSIX signals aren't reliably delivered to
      # native node/cmd process trees, so explicitly kill the whole tree.
      taskkill //PID "$DEV_PID" //T >/dev/null 2>&1 || true
      sleep 1
      taskkill //PID "$DEV_PID" //T //F >/dev/null 2>&1 || true
    else
      kill -TERM "$DEV_PID" 2>/dev/null || true
      sleep 1
      kill -KILL "$DEV_PID" 2>/dev/null || true
    fi
  fi
}
trap cleanup INT TERM EXIT

wait "$DEV_PID"
