/** Mirrors the backend test case model (backend/src/models/testCase.model.ts). */
import type { Header, PathParam, QueryParam, RequestBody } from "./request";

export type AssertionType =
  | "status_code_equals"
  | "header_equals"
  | "header_contains"
  | "body_matches_regex"
  | "body_jsonpath_equals"
  | "body_jsonpath_matches"
  | "body_json_schema"
  | "response_time_under";

export type Assertion =
  | { id: string; type: "status_code_equals"; expectedStatusCode: number }
  | { id: string; type: "header_equals"; headerName: string; expectedValue: string; caseSensitive: boolean }
  | { id: string; type: "header_contains"; headerName: string; expectedSubstring: string; caseSensitive: boolean }
  | { id: string; type: "body_matches_regex"; pattern: string; flags: string }
  | { id: string; type: "body_jsonpath_equals"; jsonPath: string; expectedValue: string }
  | { id: string; type: "body_jsonpath_matches"; jsonPath: string; pattern: string; flags: string }
  | { id: string; type: "body_json_schema"; schema: Record<string, unknown> }
  | { id: string; type: "response_time_under"; maxMs: number };

export const ASSERTION_TYPE_LABELS: Record<AssertionType, string> = {
  status_code_equals: "Status code equals",
  header_equals: "Header equals",
  header_contains: "Header contains",
  body_matches_regex: "Body matches regex",
  body_jsonpath_equals: "Body JSONPath equals",
  body_jsonpath_matches: "Body JSONPath matches",
  body_json_schema: "Body matches JSON schema",
  response_time_under: "Response time under"
};

export type MutationType =
  | "none"
  | "removed_fields"
  | "added_fields"
  | "overflow_payload"
  | "type_mutation"
  | "empty_payload"
  | "custom";

export const MUTATION_TYPE_LABELS: Record<MutationType, string> = {
  none: "Baseline",
  removed_fields: "Removed Fields",
  added_fields: "Added Fields",
  overflow_payload: "Overflow Payload",
  type_mutation: "Type Mutation",
  empty_payload: "Empty Payload",
  custom: "Custom Mutation"
};

export interface TestCase {
  id: string;
  requestId: string;
  name: string;
  description: string;
  source: "generated" | "manual";
  mutationType?: MutationType;
  mutationDescription?: string;
  headers?: Header[];
  queryParams?: QueryParam[];
  pathParams?: PathParam[];
  body?: RequestBody;
  enabled: boolean;
  assertions: Assertion[];
  createdAt: string;
  updatedAt: string;
}

export type TestCaseDraft = Omit<TestCase, "id" | "createdAt" | "updatedAt">;

export function makeLocalAssertionId(): string {
  return `local-assertion-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

export function emptyManualTestCase(requestId: string): TestCaseDraft {
  return {
    requestId,
    name: "",
    description: "",
    source: "manual",
    mutationType: "none",
    mutationDescription: "",
    enabled: true,
    assertions: []
  };
}

export function emptyAssertion(type: AssertionType = "status_code_equals"): Assertion {
  const id = makeLocalAssertionId();
  switch (type) {
    case "status_code_equals":
      return { id, type, expectedStatusCode: 200 };
    case "header_equals":
      return { id, type, headerName: "", expectedValue: "", caseSensitive: false };
    case "header_contains":
      return { id, type, headerName: "", expectedSubstring: "", caseSensitive: false };
    case "body_matches_regex":
      return { id, type, pattern: "", flags: "" };
    case "body_jsonpath_equals":
      return { id, type, jsonPath: "", expectedValue: "" };
    case "body_jsonpath_matches":
      return { id, type, jsonPath: "", pattern: "", flags: "" };
    case "body_json_schema":
      return { id, type, schema: {} };
    case "response_time_under":
      return { id, type, maxMs: 1000 };
  }
}
