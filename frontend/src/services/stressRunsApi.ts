import { apiClient } from "./api";
import type { StressRunDetail, StressRunEvent, StressRunSummary, StressTrendResult } from "../models/stressTest";

const base = (projectSlug: string) => `/api/projects/${encodeURIComponent(projectSlug)}/stress-runs`;

export const stressRunsApi = {
  start: (projectSlug: string, stressConfigId: string) =>
    apiClient.post<{ runId: string }>(base(projectSlug), { stressConfigId }),

  stop: (projectSlug: string, runId: string) =>
    apiClient.post<{ stopped: boolean }>(`${base(projectSlug)}/${runId}/stop`),

  listHistory: (projectSlug: string) => apiClient.get<StressRunSummary[]>(base(projectSlug)),

  get: (projectSlug: string, runId: string) => apiClient.get<StressRunDetail>(`${base(projectSlug)}/${runId}`),

  resultsCsvUrl: (projectSlug: string, runId: string) => `${base(projectSlug)}/${runId}/results.csv`,
  resultsJsonUrl: (projectSlug: string, runId: string) => `${base(projectSlug)}/${runId}/results.json`,

  trend: (projectSlug: string, stressConfigId: string, limit?: number) =>
    apiClient.get<StressTrendResult>(
      `${base(projectSlug)}/trend?stressConfigId=${encodeURIComponent(stressConfigId)}${limit ? `&limit=${limit}` : ""}`
    )
};

/**
 * Opens an EventSource against the run's SSE endpoint and forwards parsed
 * events until a terminal event arrives or the caller unsubscribes. The only
 * place in the frontend that isn't a plain `fetch` — `apiClient` doesn't fit
 * a long-lived stream.
 */
export function subscribeToStressEvents(
  projectSlug: string,
  runId: string,
  onEvent: (event: StressRunEvent) => void
): () => void {
  const source = new EventSource(`${base(projectSlug)}/${runId}/events`);

  source.onmessage = (message) => {
    const event = JSON.parse(message.data) as StressRunEvent;
    onEvent(event);
    if (event.type === "finished" || event.type === "error") {
      source.close();
    }
  };
  source.onerror = () => {
    // The browser will retry automatically; nothing actionable here beyond
    // letting the caller's own state reflect whatever the next event says.
  };

  return () => source.close();
}
