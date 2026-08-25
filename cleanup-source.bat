@echo off
setlocal
cd /d "%~dp0"

echo ======================================================================
echo          Veyra Production Environment Preparation and Cleanup
echo ======================================================================
echo.
echo This script will verify production builds and remove all source code
echo [TypeScript files, test suites, internal docs] to leave ONLY a clean,
echo production-ready runtime environment.
echo.

rem 1. Check if backend and frontend dist exist
if exist "backend\dist\main\server.js" goto check_frontend
goto do_build

:check_frontend
if exist "frontend\dist\index.html" goto build_ok
goto do_build

:do_build
echo [1/3] Production dist not found. Building backend and frontend...
call npm run build
if errorlevel 1 (
  echo [ERROR] Build failed. Aborting source cleanup.
  exit /b 1
)
goto build_done

:build_ok
echo [1/3] Production build artifacts verified: backend\dist and frontend\dist exist.

:build_done
echo.
echo [2/3] Removing source code and internal development files...

if exist "backend\src" (
  echo   - Removing backend\src...
  rd /s /q "backend\src"
)
if exist "backend\tests" (
  echo   - Removing backend\tests...
  rd /s /q "backend\tests"
)
if exist "backend\tsconfig.json" del /f /q "backend\tsconfig.json" 2>nul

if exist "frontend\src" (
  echo   - Removing frontend\src...
  rd /s /q "frontend\src"
)
if exist "frontend\tests" (
  echo   - Removing frontend\tests...
  rd /s /q "frontend\tests"
)
if exist "frontend\tsconfig.json" del /f /q "frontend\tsconfig.json" 2>nul
if exist "frontend\tsconfig.app.json" del /f /q "frontend\tsconfig.app.json" 2>nul
if exist "frontend\tsconfig.node.json" del /f /q "frontend\tsconfig.node.json" 2>nul
if exist "frontend\postcss.config.js" del /f /q "frontend\postcss.config.js" 2>nul
if exist "frontend\tailwind.config.js" del /f /q "frontend\tailwind.config.js" 2>nul

if exist "tests" (
  echo   - Removing tests...
  rd /s /q "tests"
)
if exist "mock-server" (
  echo   - Removing mock-server...
  rd /s /q "mock-server"
)
if exist ".claude" (
  echo   - Removing .claude metadata...
  rd /s /q ".claude"
)

echo   - Removing internal dev documentation...
del /f /q PHASE_*.md 2>nul
del /f /q CLAUDE.md 2>nul
del /f /q DEVELOPMENT.md 2>nul
del /f /q PATTERNS.md 2>nul

echo.
echo [3/3] Ensuring required runtime folders exist...
if not exist "projects" mkdir "projects"
if not exist "reports" mkdir "reports"
if not exist "data" mkdir "data"
if not exist "logs" mkdir "logs"

echo.
echo ======================================================================
echo  SUCCESS: All source code removed. Production environment ready!
echo ======================================================================
echo.
echo Production-Ready Files Retained:
echo   - backend\dist\ [Compiled Node.js Server]
echo   - frontend\dist\ [Optimized Web UI]
echo   - config\ [default.json]
echo   - install\ [install.bat / install.sh]
echo   - run\ [run.bat / run.sh]
echo   - Documentation: README.md, INSTALLATION.md, USER_GUIDE.md, Feature-List.md, ARCHITECTURE.md
echo.
echo You can run Veyra anytime using:
echo   run\run.bat   [Windows]
echo   run/run.sh    [Linux / macOS]
echo ======================================================================
