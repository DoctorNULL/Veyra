import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useThemeStore } from "../stores/themeStore";
import { useActiveProject, useProjectStore } from "../stores/projectStore";
import { useVariablesStore } from "../stores/variablesStore";
import { useAuthenticationStore } from "../stores/authenticationStore";
import { BackendStatus } from "../components/BackendStatus";
import { Toaster } from "../components/Toaster";

const NAV_ITEMS = [
  { to: "/projects", label: "Projects" },
  { to: "/requests", label: "Requests" },
  { to: "/variables", label: "Variables" },
  { to: "/environments", label: "Environments" },
  { to: "/authentication", label: "Authentication" },
  { to: "/test-cases", label: "Test Cases" },
  { to: "/test-runner", label: "Test Runner" },
  { to: "/stress-testing", label: "Stress Testing" },
  { to: "/reports", label: "Reports" },
  { to: "/history", label: "History" },
  { to: "/settings", label: "Settings" },
  { to: "/help", label: "Help" }
];

export function AppShell() {
  const { theme, toggleTheme } = useThemeStore();
  const activeProject = useActiveProject();
  const { environments, activeEnvironmentId, load: loadVariables } = useVariablesStore();
  const { config: authConfig, load: loadAuthentication } = useAuthenticationStore();
  const refreshProjects = useProjectStore((s) => s.refresh);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // A route change means the user picked a destination — close the mobile drawer.
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // "?" jumps to the Help page, unless the user is typing somewhere.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "?") return;
      const target = event.target as HTMLElement | null;
      const typing = target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (typing || target?.isContentEditable) return;
      event.preventDefault();
      navigate("/help");
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [navigate]);

  // The project list is otherwise only fetched by ProjectsPage itself, so a
  // hard navigation straight to e.g. /variables would leave `projects` empty
  // and `activeSlug` (persisted in localStorage) unable to resolve to a real
  // project — every page, and the header below, depends on this being loaded.
  useEffect(() => {
    void refreshProjects();
  }, [refreshProjects]);

  // Loaded here (not just on the Variables/Environments pages) so the header
  // indicator below is accurate regardless of which page is showing.
  useEffect(() => {
    if (activeProject) {
      void loadVariables(activeProject.slug);
      void loadAuthentication(activeProject.slug);
    }
  }, [activeProject?.slug, loadVariables, loadAuthentication]);

  const activeEnvironment = environments.find((e) => e.id === activeEnvironmentId) ?? null;

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/50 md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col border-r border-slate-200 bg-slate-50 transition-transform duration-200 dark:border-slate-800 dark:bg-slate-950 md:relative md:z-auto md:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-2 px-4 py-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-veyra-600 text-sm font-bold text-white">
            V
          </span>
          <span className="text-lg font-semibold tracking-tight">Veyra</span>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-2">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `block rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-veyra-100 text-veyra-700 dark:bg-veyra-600/20 dark:text-veyra-400"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 px-4 py-3 dark:border-slate-800 sm:px-6">
          <div className="flex min-w-0 items-center gap-4 overflow-hidden">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
              className="shrink-0 rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900 md:hidden"
            >
              ☰
            </button>
            <BackendStatus />
            <span className="hidden truncate text-sm text-slate-500 dark:text-slate-400 sm:inline">
              {activeProject ? (
                <>
                  Project: <span className="font-medium text-slate-700 dark:text-slate-200">{activeProject.name}</span>
                </>
              ) : (
                "No project open"
              )}
            </span>
            {activeProject && (
              <span className="hidden text-sm text-slate-500 dark:text-slate-400 lg:inline">
                Environment:{" "}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {activeEnvironment ? activeEnvironment.name : "None"}
                </span>
              </span>
            )}
            {activeProject && (
              <span className="hidden text-sm text-slate-500 dark:text-slate-400 lg:inline">
                Auth:{" "}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {authConfig?.enabled ? "Configured" : "None"}
                </span>
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/help"
              title="Help & keyboard shortcuts"
              aria-label="Help & keyboard shortcuts"
              className="rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              ?
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              {theme === "dark" ? "Light mode" : "Dark mode"}
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      <Toaster />
    </div>
  );
}
