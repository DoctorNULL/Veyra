import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./layouts/AppShell";
import { ProjectsPage } from "./pages/ProjectsPage";
import { RequestsPage } from "./pages/RequestsPage";
import { VariablesPage } from "./pages/VariablesPage";
import { EnvironmentsPage } from "./pages/EnvironmentsPage";
import { AuthenticationPage } from "./pages/AuthenticationPage";
import { TestCasesPage } from "./pages/TestCasesPage";
import { TestRunnerPage } from "./pages/TestRunnerPage";
import { StressTestingPage } from "./pages/StressTestingPage";
import { ReportsPage } from "./pages/ReportsPage";
import { HistoryPage } from "./pages/HistoryPage";
import { SettingsPage } from "./pages/SettingsPage";
import { HelpPage } from "./pages/HelpPage";

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/projects" replace />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="requests" element={<RequestsPage />} />
        <Route path="variables" element={<VariablesPage />} />
        <Route path="environments" element={<EnvironmentsPage />} />
        <Route path="authentication" element={<AuthenticationPage />} />
        <Route path="test-cases" element={<TestCasesPage />} />
        <Route path="test-runner" element={<TestRunnerPage />} />
        <Route path="stress-testing" element={<StressTestingPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="help" element={<HelpPage />} />
      </Route>
    </Routes>
  );
}
