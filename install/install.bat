@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0.."

echo === Veyra Installer ===

where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js is not installed. Install Node.js ^>= 18.18 from https://nodejs.org and re-run this script.
  exit /b 1
)

node -e "const [maj,min]=process.versions.node.split('.').map(Number); if (maj<18 || (maj===18 && min<18)) { console.error('ERROR: Node.js '+process.versions.node+' found, but Veyra requires >= 18.18. Please upgrade Node.js.'); process.exit(1);} else { console.log('Node.js '+process.versions.node+' detected.'); }"
if errorlevel 1 exit /b 1

where npm >nul 2>nul
if errorlevel 1 (
  echo ERROR: npm is not installed ^(it should ship with Node.js^).
  exit /b 1
)
for /f "delims=" %%v in ('npm -v') do set NPM_VERSION=%%v
echo npm %NPM_VERSION% detected.

echo Installing dependencies (this may take a few minutes)...
call npm install
if errorlevel 1 (
  echo ERROR: npm install failed.
  exit /b 1
)

echo Creating required directories...
if not exist projects mkdir projects
if not exist reports mkdir reports
if not exist logs mkdir logs
if not exist data mkdir data

if not exist config\local.json (
  echo Creating local configuration ^(config\local.json^)...
  copy /y config\default.json config\local.json >nul
)

echo.
echo === Veyra installed successfully ===
echo Run run\run.bat to start Veyra.
echo To change ports without editing config\local.json, copy .env.example to .env and edit it.
