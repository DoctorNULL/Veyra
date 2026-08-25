import { apiClient } from "./api";
import type { Variable, VariableDraft } from "../models/variable";

const base = (projectSlug: string) => `/api/projects/${encodeURIComponent(projectSlug)}/variables`;

export const variablesApi = {
  list: (projectSlug: string) => apiClient.get<Variable[]>(base(projectSlug)),

  create: (projectSlug: string, input: VariableDraft) => apiClient.post<Variable>(base(projectSlug), input),

  update: (projectSlug: string, variableId: string, input: Partial<VariableDraft>) =>
    apiClient.patch<Variable>(`${base(projectSlug)}/${variableId}`, input),

  remove: (projectSlug: string, variableId: string) =>
    apiClient.delete<void>(`${base(projectSlug)}/${variableId}`)
};
