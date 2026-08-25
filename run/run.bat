@echo off
setlocal
cd /d "%~dp0.."

if not exist node_modules (
  echo Dependencies are not installed yet. Run install\install.bat first.
  exit /b 1
)

echo Starting Veyra (backend + frontend)... press Ctrl+C to stop.
echo (Ports come from .env / VEYRA_*_PORT env vars / config\local.json / config\default.json, in that order.)

if exist backend\src (
  call npm run dev
) else (
  call npm run start
)
