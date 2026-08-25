import type { Assertion, MutationType, TestCase } from "../models/testCase";
import type { Header, PathParam, QueryParam, RequestBody, RequestDefinition } from "../models/request";

export type SmartTestCategory =
  | "valid_baseline"
  | "valid_boundary"
  | "missing_fields"
  | "type_mismatch"
  | "boundary_numbers"
  | "semantic_format"
  | "security_auth"
  | "headers_protocol"
  | "overflow_payload";

export interface SmartGeneratedTestCase {
  requestId: string;
  name: string;
  description: string;
  source: "generated";
  mutationType: MutationType;
  mutationDescription?: string;
  headers?: Header[];
  queryParams?: QueryParam[];
  pathParams?: PathParam[];
  body?: RequestBody;
  enabled: boolean;
  category: SmartTestCategory;
  tag: string;
  expectedStatusCategory: "2xx" | "4xx" | "5xx" | "any";
  assertions: Assertion[];
}

export const CATEGORY_LABELS: Record<SmartTestCategory, string> = {
  valid_baseline: "Valid Baseline",
  valid_boundary: "Valid Boundaries",
  missing_fields: "Missing Fields",
  type_mismatch: "Type Mismatch",
  boundary_numbers: "Boundary & Numbers",
  semantic_format: "Semantic & Format",
  security_auth: "Security & Probes",
  headers_protocol: "Malformed Protocol",
  overflow_payload: "Buffer Overflow"
};

const SEMANTIC_PATTERNS = {
  email: /email|e_mail|mail_address/i,
  username: /username|user_name|login_name|account_name/i,
  password: /password|pass_word|passwd|secret|api_key|token/i,
  phone: /phone|telephone|mobile|cell_phone/i,
  uuid: /uuid|guid|unique_id/i,
  id: /(^|_)id$|user_id|account_id|item_id|product_id|order_id/i,
  url: /url|website|link|endpoint|avatar_url|image_url/i,
  date: /(^|_)date$|birth_date|start_date|end_date|created_date/i,
  timestamp: /timestamp|created_at|updated_at|deleted_at/i,
  age: /(^|_)age$/i,
  price: /price|amount|cost|fee|total|subtotal|salary/i,
  quantity: /quantity|count|qty|items_count|stock|limit|page|offset/i,
  booleanFlag: /is_|has_|can_|active|enabled|verified|admin/i
};

export function detectFieldSemantic(fieldName: string): keyof typeof SEMANTIC_PATTERNS | null {
  for (const [semantic, regex] of Object.entries(SEMANTIC_PATTERNS)) {
    if (regex.test(fieldName)) {
      return semantic as keyof typeof SEMANTIC_PATTERNS;
    }
  }
  return null;
}

let assertionSeq = 0;
function makeLocalAssertionId(): string {
  assertionSeq += 1;
  return `gen-assert-${Date.now()}-${assertionSeq}`;
}

function tryParseJson(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * 100% Offline Rule-Based Smart Test Generator.
 * Deterministically analyzes request definitions (Path Params, Query Params, Headers, Cookies, Body, and SLA).
 */
export function generateOfflineSmartTests(request: RequestDefinition): SmartGeneratedTestCase[] {
  const tests: SmartGeneratedTestCase[] = [];
  const maxMs = request.expectedResponseTimeMs || 1000;

  const parsedJsonBody = request.body.mode === "json" ? tryParseJson(request.body.content) : null;
  const formFields =
    request.body.mode === "form-urlencoded" || request.body.mode === "multipart"
      ? request.body.fields.filter((f) => f.enabled)
      : [];
  const queryParams = request.queryParams.filter((q) => q.enabled);
  const pathParams = request.pathParams;
  const headers = request.headers.filter((h) => h.enabled);

  // ==========================================
  // 1. VALID TEST SUITES
  // ==========================================
  const baselineExpectedStatus = request.validResponseExample?.expectedStatusCode ?? (request.method === "POST" ? 201 : 200);
  const baselineAssertions: Assertion[] = [
    { id: makeLocalAssertionId(), type: "status_code_equals", expectedStatusCode: baselineExpectedStatus },
    { id: makeLocalAssertionId(), type: "response_time_under", maxMs }
  ];

  if (request.validResponseExample?.expectedContentType) {
    baselineAssertions.push({
      id: makeLocalAssertionId(),
      type: "header_contains",
      headerName: "content-type",
      expectedSubstring: request.validResponseExample.expectedContentType,
      caseSensitive: false
    });
  }

  tests.push({
    requestId: request.id,
    name: `${request.name} - Valid Baseline`,
    description: `Valid: Dispatches standard request and asserts HTTP ${baselineExpectedStatus} within ${maxMs}ms SLA.`,
    source: "generated",
    mutationType: "none",
    body: request.body,
    enabled: true,
    category: "valid_baseline",
    tag: "Baseline Valid",
    expectedStatusCategory: "2xx",
    assertions: baselineAssertions
  });

  if (parsedJsonBody && Object.keys(parsedJsonBody).length > 0) {
    // 1.2 Minimum Valid Boundaries
    const minValidBody: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(parsedJsonBody)) {
      const semantic = detectFieldSemantic(key);
      if (typeof val === "string") {
        if (semantic === "email") minValidBody[key] = "a@b.co";
        else if (semantic === "phone") minValidBody[key] = "+1000000000";
        else minValidBody[key] = "a";
      } else if (typeof val === "number") {
        minValidBody[key] = 1;
      } else if (typeof val === "boolean") {
        minValidBody[key] = false;
      } else {
        minValidBody[key] = val;
      }
    }

    tests.push({
      requestId: request.id,
      name: `${request.name} - Valid: Minimum Valid Values`,
      description: "Valid: Exercises minimum allowable string lengths and lowest positive values.",
      source: "generated",
      mutationType: "custom",
      mutationDescription: "Minimum valid boundaries",
      body: { mode: "json", content: JSON.stringify(minValidBody, null, 2) },
      enabled: true,
      category: "valid_boundary",
      tag: "Valid Minimums",
      expectedStatusCategory: "2xx",
      assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
    });

    // 1.3 Maximum Valid Boundaries
    const maxValidBody: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(parsedJsonBody)) {
      const semantic = detectFieldSemantic(key);
      if (typeof val === "string") {
        if (semantic === "email") maxValidBody[key] = "very.long.valid.email.address.testing@domain.subdomain.org";
        else if (semantic === "phone") maxValidBody[key] = "+15551234567890";
        else maxValidBody[key] = "A".repeat(128);
      } else if (typeof val === "number") {
        if (semantic === "age") maxValidBody[key] = 120;
        else if (semantic === "price") maxValidBody[key] = 99999.99;
        else maxValidBody[key] = 100000;
      } else if (typeof val === "boolean") {
        maxValidBody[key] = true;
      } else {
        maxValidBody[key] = val;
      }
    }

    tests.push({
      requestId: request.id,
      name: `${request.name} - Valid: Maximum Valid Values`,
      description: "Valid: Exercises maximum allowable string lengths and high valid numeric boundaries.",
      source: "generated",
      mutationType: "custom",
      mutationDescription: "Maximum valid boundaries",
      body: { mode: "json", content: JSON.stringify(maxValidBody, null, 2) },
      enabled: true,
      category: "valid_boundary",
      tag: "Valid Maximums",
      expectedStatusCategory: "2xx",
      assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
    });
  }

  // ==========================================
  // 2. INVALID / FUZZING TEST SUITES
  // ==========================================
  // 2.1 MISSING REQUIRED FIELDS, PARAMS & AUTH
  if (parsedJsonBody && Object.keys(parsedJsonBody).length > 0) {
    for (const fieldName of Object.keys(parsedJsonBody)) {
      const mutated = { ...parsedJsonBody };
      delete mutated[fieldName];

      tests.push({
        requestId: request.id,
        name: `${request.name} - Missing Field: '${fieldName}'`,
        description: `Invalid: Omits required field '${fieldName}'. Server should reject with 4xx.`,
        source: "generated",
        mutationType: "removed_fields",
        mutationDescription: `Omitted property '${fieldName}'`,
        body: { mode: "json", content: JSON.stringify(mutated, null, 2) },
        enabled: true,
        category: "missing_fields",
        tag: "Missing Field",
        expectedStatusCategory: "4xx",
        assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
      });
    }

    // Empty Object {}
    tests.push({
      requestId: request.id,
      name: `${request.name} - Empty Payload '{}'`,
      description: "Invalid: Sends completely empty payload. Server should return client error (400/422).",
      source: "generated",
      mutationType: "empty_payload",
      mutationDescription: "Empty JSON object {}",
      body: { mode: "json", content: "{}" },
      enabled: true,
      category: "missing_fields",
      tag: "Empty Payload",
      expectedStatusCategory: "4xx",
      assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
    });
  }

  // Missing Form Fields
  if (formFields.length > 0) {
    for (const field of formFields) {
      const mutatedFields = formFields.filter((f) => f.name !== field.name);
      tests.push({
        requestId: request.id,
        name: `${request.name} - Missing Form Field: '${field.name}'`,
        description: `Invalid: Omits form field '${field.name}'.`,
        source: "generated",
        mutationType: "removed_fields",
        mutationDescription: `Omitted form field: ${field.name}`,
        body: { mode: request.body.mode as "form-urlencoded" | "multipart", fields: mutatedFields },
        enabled: true,
        category: "missing_fields",
        tag: "Missing Form Field",
        expectedStatusCategory: "4xx",
        assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
      });
    }
  }

  // Missing Query Params
  if (queryParams.length > 0) {
    for (const param of queryParams) {
      const mutatedQueryParams = queryParams.filter((q) => q.name !== param.name);
      tests.push({
        requestId: request.id,
        name: `${request.name} - Missing Query Param: '${param.name}'`,
        description: `Invalid: Omits query parameter '${param.name}' to test missing parameter handling.`,
        source: "generated",
        mutationType: "removed_fields",
        mutationDescription: `Omitted query parameter '${param.name}'`,
        queryParams: mutatedQueryParams,
        body: request.body,
        enabled: true,
        category: "missing_fields",
        tag: "Missing Query Param",
        expectedStatusCategory: "4xx",
        assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
      });
    }
  }

  // Empty Path Params
  if (pathParams.length > 0) {
    for (const param of pathParams) {
      const mutatedPathParams = pathParams.map((p) => (p.name === param.name ? { ...p, value: "" } : p));
      tests.push({
        requestId: request.id,
        name: `${request.name} - Empty Path Param: '${param.name}'`,
        description: `Invalid: Supplies empty string for path parameter '${param.name}'. Server should return 404/400.`,
        source: "generated",
        mutationType: "removed_fields",
        mutationDescription: `Set path parameter '${param.name}' to empty string`,
        pathParams: mutatedPathParams,
        body: request.body,
        enabled: true,
        category: "missing_fields",
        tag: "Empty Path Param",
        expectedStatusCategory: "4xx",
        assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
      });
    }
  }

  // Missing Authorization Header
  const authHeader = headers.find((h) => h.name.toLowerCase() === "authorization");
  if (authHeader) {
    tests.push({
      requestId: request.id,
      name: `${request.name} - Missing Authorization Header`,
      description: "Auth: Omits Authorization header to verify 401 Unauthorized response enforcement.",
      source: "generated",
      mutationType: "removed_fields",
      mutationDescription: "Omitted Authorization header",
      headers: headers.filter((h) => h.name.toLowerCase() !== "authorization"),
      body: request.body,
      enabled: true,
      category: "missing_fields",
      tag: "Missing Auth",
      expectedStatusCategory: "4xx",
      assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
    });
  }

  // 2.2 TYPE MISMATCH & CORRUPTION
  if (parsedJsonBody) {
    for (const [key, val] of Object.entries(parsedJsonBody)) {
      const corruptedValue = typeof val === "string" ? [1, 2, 3] : typeof val === "number" ? "not_a_number" : { nested: true };
      const mutated = { ...parsedJsonBody, [key]: corruptedValue };

      tests.push({
        requestId: request.id,
        name: `${request.name} - Type Mismatch: '${key}'`,
        description: `Invalid Type: Injects unexpected data type into field '${key}'.`,
        source: "generated",
        mutationType: "type_mutation",
        mutationDescription: `Injected incompatible data type into '${key}'`,
        body: { mode: "json", content: JSON.stringify(mutated, null, 2) },
        enabled: true,
        category: "type_mismatch",
        tag: "Type Mismatch",
        expectedStatusCategory: "4xx",
        assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
      });

      const nullMutated = { ...parsedJsonBody, [key]: null };
      tests.push({
        requestId: request.id,
        name: `${request.name} - Null Value: '${key}'`,
        description: `Invalid: Sets field '${key}' to null.`,
        source: "generated",
        mutationType: "type_mutation",
        mutationDescription: `Passed null value for '${key}'`,
        body: { mode: "json", content: JSON.stringify(nullMutated, null, 2) },
        enabled: true,
        category: "type_mismatch",
        tag: "Null Field",
        expectedStatusCategory: "4xx",
        assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
      });
    }
  }

  // 2.3 NUMERIC BOUNDARY & VALUE VIOLATIONS
  if (parsedJsonBody) {
    for (const [key, val] of Object.entries(parsedJsonBody)) {
      const semantic = detectFieldSemantic(key);
      if (typeof val === "number" || semantic === "age" || semantic === "price" || semantic === "quantity") {
        const negMutated = { ...parsedJsonBody, [key]: -1 };
        tests.push({
          requestId: request.id,
          name: `${request.name} - Negative Value: '${key}' (-1)`,
          description: `Boundary: Injects negative number -1 into '${key}'.`,
          source: "generated",
          mutationType: "overflow_payload",
          mutationDescription: `Set '${key}' to -1`,
          body: { mode: "json", content: JSON.stringify(negMutated, null, 2) },
          enabled: true,
          category: "boundary_numbers",
          tag: "Negative Number",
          expectedStatusCategory: "4xx",
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
        });

        const zeroMutated = { ...parsedJsonBody, [key]: 0 };
        tests.push({
          requestId: request.id,
          name: `${request.name} - Zero Value: '${key}' (0)`,
          description: `Boundary: Injects 0 into '${key}'.`,
          source: "generated",
          mutationType: "overflow_payload",
          mutationDescription: `Set '${key}' to 0`,
          body: { mode: "json", content: JSON.stringify(zeroMutated, null, 2) },
          enabled: true,
          category: "boundary_numbers",
          tag: "Zero Value",
          expectedStatusCategory: "4xx",
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
        });

        const maxIntMutated = { ...parsedJsonBody, [key]: Number.MAX_SAFE_INTEGER };
        tests.push({
          requestId: request.id,
          name: `${request.name} - Overflow: '${key}' (MAX_SAFE_INTEGER)`,
          description: `Overflow: Injects MAX_SAFE_INTEGER (${Number.MAX_SAFE_INTEGER}) into '${key}'.`,
          source: "generated",
          mutationType: "overflow_payload",
          mutationDescription: `Injected MAX_SAFE_INTEGER into '${key}'`,
          body: { mode: "json", content: JSON.stringify(maxIntMutated, null, 2) },
          enabled: true,
          category: "boundary_numbers",
          tag: "Numeric Overflow",
          expectedStatusCategory: "4xx",
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 3 }]
        });
      }
    }
  }

  // Path Param numeric violations
  if (pathParams.length > 0) {
    for (const param of pathParams) {
      const isNum = /id|page|order|user|item|product|account/i.test(param.name) || /^\d+$/.test(param.value);
      if (isNum) {
        const mutatedNeg = pathParams.map((p) => (p.name === param.name ? { ...p, value: "-1" } : p));
        tests.push({
          requestId: request.id,
          name: `${request.name} - Negative Path Param: '${param.name}' (-1)`,
          description: `Boundary: Injects negative integer -1 into path parameter '${param.name}'.`,
          source: "generated",
          mutationType: "overflow_payload",
          mutationDescription: `Set path parameter '${param.name}' to -1`,
          pathParams: mutatedNeg,
          body: request.body,
          enabled: true,
          category: "boundary_numbers",
          tag: "Negative Path ID",
          expectedStatusCategory: "4xx",
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
        });
      }
    }
  }

  // Query Param numeric violations
  if (queryParams.length > 0) {
    for (const param of queryParams) {
      const isNum = /id|page|limit|offset|count|size|price|age/i.test(param.name) || /^\d+$/.test(param.value);
      if (isNum) {
        const mutatedNeg = queryParams.map((q) => (q.name === param.name ? { ...q, value: "-1" } : q));
        tests.push({
          requestId: request.id,
          name: `${request.name} - Negative Query Param: '${param.name}' (-1)`,
          description: `Boundary: Sets query parameter '${param.name}' to -1.`,
          source: "generated",
          mutationType: "overflow_payload",
          mutationDescription: `Set query param '${param.name}' to -1`,
          queryParams: mutatedNeg,
          body: request.body,
          enabled: true,
          category: "boundary_numbers",
          tag: "Negative Query Param",
          expectedStatusCategory: "4xx",
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
        });
      }
    }
  }

  // 2.4 SEMANTIC FORMAT VIOLATIONS (Email, UUID, IDs, Strings)
  if (parsedJsonBody) {
    for (const [key, val] of Object.entries(parsedJsonBody)) {
      const semantic = detectFieldSemantic(key);
      if (typeof val === "string" || semantic === "email" || semantic === "username") {
        const emptyStrMutated = { ...parsedJsonBody, [key]: "" };
        tests.push({
          requestId: request.id,
          name: `${request.name} - Empty String: '${key}' ("")`,
          description: `Format: Sets '${key}' to empty string.`,
          source: "generated",
          mutationType: "type_mutation",
          mutationDescription: `Set '${key}' to empty string ""`,
          body: { mode: "json", content: JSON.stringify(emptyStrMutated, null, 2) },
          enabled: true,
          category: "semantic_format",
          tag: "Empty String",
          expectedStatusCategory: "4xx",
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
        });
      }

      if (semantic === "email") {
        const malformedEmailMutated = { ...parsedJsonBody, [key]: "plainaddress-not-an-email" };
        tests.push({
          requestId: request.id,
          name: `${request.name} - Malformed Email: '${key}'`,
          description: `Semantic: Injects invalid email format into '${key}'.`,
          source: "generated",
          mutationType: "type_mutation",
          mutationDescription: `Injected malformed email format into '${key}'`,
          body: { mode: "json", content: JSON.stringify(malformedEmailMutated, null, 2) },
          enabled: true,
          category: "semantic_format",
          tag: "Malformed Email",
          expectedStatusCategory: "4xx",
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
        });
      }

      if (semantic === "uuid") {
        const invalidUuidMutated = { ...parsedJsonBody, [key]: "invalid-uuid-12345" };
        tests.push({
          requestId: request.id,
          name: `${request.name} - Invalid UUID: '${key}'`,
          description: `Semantic: Injects non-UUID format into '${key}'.`,
          source: "generated",
          mutationType: "type_mutation",
          mutationDescription: `Injected non-UUID format into '${key}'`,
          body: { mode: "json", content: JSON.stringify(invalidUuidMutated, null, 2) },
          enabled: true,
          category: "semantic_format",
          tag: "Invalid UUID",
          expectedStatusCategory: "4xx",
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
        });
      }

      if (semantic === "id") {
        const nonExistentIdMutated = { ...parsedJsonBody, [key]: 999999999 };
        tests.push({
          requestId: request.id,
          name: `${request.name} - Non-Existent ID: '${key}' (999999999)`,
          description: `Semantic: Injects non-existent ID 999999999 into '${key}'. Should return 404 or 400.`,
          source: "generated",
          mutationType: "custom",
          mutationDescription: `Injected non-existent ID into '${key}'`,
          body: { mode: "json", content: JSON.stringify(nonExistentIdMutated, null, 2) },
          enabled: true,
          category: "semantic_format",
          tag: "Non-Existent ID",
          expectedStatusCategory: "4xx",
          assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
        });
      }
    }
  }

  // Non-existent ID in Path Params
  if (pathParams.length > 0) {
    for (const param of pathParams) {
      const mutatedNonExistent = pathParams.map((p) =>
        p.name === param.name ? { ...p, value: "999999999" } : p
      );
      tests.push({
        requestId: request.id,
        name: `${request.name} - Non-Existent Path ID: '${param.name}' (999999999)`,
        description: `Semantic: Injects non-existent entity ID 999999999 into path parameter '${param.name}'. Expected 404 Not Found.`,
        source: "generated",
        mutationType: "custom",
        mutationDescription: `Set path parameter '${param.name}' to 999999999`,
        pathParams: mutatedNonExistent,
        body: request.body,
        enabled: true,
        category: "semantic_format",
        tag: "Non-Existent Path ID",
        expectedStatusCategory: "4xx",
        assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
      });
    }
  }

  // 2.5 SECURITY, AUTH & INJECTION PROBES
  // Body Probes
  if (parsedJsonBody) {
    const injectedProbes: Record<string, unknown> = {
      ...parsedJsonBody,
      __unexpected_security_probe__: "'; DROP TABLE users; -- <script>alert(1)</script>",
      __privilege_escalation_flag__: true
    };
    tests.push({
      requestId: request.id,
      name: `${request.name} - Security Probes & Injections`,
      description: "Security: Injects unexpected properties, SQL injection tokens, and XSS probe strings.",
      source: "generated",
      mutationType: "added_fields",
      mutationDescription: "Injected unexpected properties and security probes",
      body: { mode: "json", content: JSON.stringify(injectedProbes, null, 2) },
      enabled: true,
      category: "security_auth",
      tag: "Security Probes",
      expectedStatusCategory: "4xx",
      assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
    });
  }

  // Path Traversal & SQL in Path Params
  if (pathParams.length > 0) {
    for (const param of pathParams) {
      const mutatedTraversal = pathParams.map((p) =>
        p.name === param.name ? { ...p, value: "../../../etc/passwd" } : p
      );
      tests.push({
        requestId: request.id,
        name: `${request.name} - Path Traversal Probe: '${param.name}'`,
        description: `Security: Injects path traversal probe '../../../etc/passwd' into path parameter '${param.name}'.`,
        source: "generated",
        mutationType: "added_fields",
        mutationDescription: `Injected path traversal probe into '${param.name}'`,
        pathParams: mutatedTraversal,
        body: request.body,
        enabled: true,
        category: "security_auth",
        tag: "Path Traversal",
        expectedStatusCategory: "4xx",
        assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
      });

      const mutatedSql = pathParams.map((p) =>
        p.name === param.name ? { ...p, value: "1' OR '1'='1" } : p
      );
      tests.push({
        requestId: request.id,
        name: `${request.name} - SQL Probe: Path '${param.name}'`,
        description: `Security: Injects SQL injection tokens into path parameter '${param.name}'.`,
        source: "generated",
        mutationType: "added_fields",
        mutationDescription: `Injected SQL probe into path parameter '${param.name}'`,
        pathParams: mutatedSql,
        body: request.body,
        enabled: true,
        category: "security_auth",
        tag: "Path SQL Probe",
        expectedStatusCategory: "4xx",
        assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
      });
    }
  }

  // SQL & XSS in Query Params & Injected Admin Query
  if (queryParams.length > 0) {
    for (const param of queryParams) {
      const mutatedSql = queryParams.map((q) =>
        q.name === param.name ? { ...q, value: "' OR '1'='1' --" } : q
      );
      tests.push({
        requestId: request.id,
        name: `${request.name} - SQL Probe: Query '${param.name}'`,
        description: `Security: Injects SQL injection probe into query parameter '${param.name}'.`,
        source: "generated",
        mutationType: "added_fields",
        mutationDescription: `Injected SQL probe into query param '${param.name}'`,
        queryParams: mutatedSql,
        body: request.body,
        enabled: true,
        category: "security_auth",
        tag: "Query SQL Probe",
        expectedStatusCategory: "4xx",
        assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
      });
    }

    const injectedAdmin = [
      ...queryParams,
      { id: makeLocalAssertionId(), name: "__admin", value: "true", enabled: true, required: false, type: "string" as const },
      { id: makeLocalAssertionId(), name: "role", value: "superuser", enabled: true, required: false, type: "string" as const }
    ];
    tests.push({
      requestId: request.id,
      name: `${request.name} - Injected Admin Query Parameters`,
      description: "Security: Injects unexpected administrative query parameters (?__admin=true&role=superuser).",
      source: "generated",
      mutationType: "added_fields",
      mutationDescription: "Injected admin query parameters '?__admin=true&role=superuser'",
      queryParams: injectedAdmin,
      body: request.body,
      enabled: true,
      category: "security_auth",
      tag: "Admin Query Probe",
      expectedStatusCategory: "4xx",
      assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
    });
  }

  // Cookies & Auth Header Tampering
  const cookieHeaderIndex = headers.findIndex((h) => h.name.toLowerCase() === "cookie");
  if (cookieHeaderIndex >= 0) {
    const mutatedHeaders = [...headers];
    mutatedHeaders[cookieHeaderIndex] = {
      ...mutatedHeaders[cookieHeaderIndex],
      value: "session_id=invalid_expired_token_99999; role=admin; is_admin=1"
    };
    tests.push({
      requestId: request.id,
      name: `${request.name} - Tampered Session & Admin Cookie`,
      description: "Security/Auth: Injects invalid session token and elevated role cookie (role=admin).",
      source: "generated",
      mutationType: "added_fields",
      mutationDescription: "Tampered session cookie with expired token and role=admin",
      headers: mutatedHeaders,
      body: request.body,
      enabled: true,
      category: "security_auth",
      tag: "Tampered Cookie",
      expectedStatusCategory: "4xx",
      assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
    });
  } else {
    tests.push({
      requestId: request.id,
      name: `${request.name} - Injected Privilege Cookie Probe`,
      description: "Security/Auth: Sends forged administrative session cookie to verify session validation.",
      source: "generated",
      mutationType: "added_fields",
      mutationDescription: "Injected Cookie header 'session_id=forged_admin; role=admin'",
      headers: [
        ...headers,
        { id: makeLocalAssertionId(), name: "Cookie", value: "session_id=forged_admin; role=admin", enabled: true }
      ],
      body: request.body,
      enabled: true,
      category: "security_auth",
      tag: "Cookie Injection",
      expectedStatusCategory: "4xx",
      assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
    });
  }

  if (authHeader) {
    const tamperedAuth = headers.map((h) =>
      h.name.toLowerCase() === "authorization"
        ? { ...h, value: "Bearer invalid_expired_forged_token_99999" }
        : h
    );
    tests.push({
      requestId: request.id,
      name: `${request.name} - Invalid / Forged Bearer Token`,
      description: "Auth: Passes invalid/forged Bearer token in Authorization header. Expected 401.",
      source: "generated",
      mutationType: "type_mutation",
      mutationDescription: "Replaced Bearer token with forged string",
      headers: tamperedAuth,
      body: request.body,
      enabled: true,
      category: "security_auth",
      tag: "Forged Bearer Token",
      expectedStatusCategory: "4xx",
      assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
    });
  }

  // 2.6 BUFFER OVERFLOW PAYLOADS
  if (request.body.mode === "json") {
    const overflowBuffer = "A".repeat(10000);
    const mutatedOverflow: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(parsedJsonBody || {})) {
      mutatedOverflow[k] = typeof v === "string" ? overflowBuffer : v;
    }
    mutatedOverflow["__overflow_buffer__"] = overflowBuffer;

    tests.push({
      requestId: request.id,
      name: `${request.name} - 10KB Payload Buffer Overflow`,
      description: "Resilience: Injects 10KB character buffer to test server payload parsing resilience.",
      source: "generated",
      mutationType: "overflow_payload",
      mutationDescription: "Injected 10KB repetitive character buffer",
      body: { mode: "json", content: JSON.stringify(mutatedOverflow, null, 2) },
      enabled: true,
      category: "overflow_payload",
      tag: "Buffer Overflow",
      expectedStatusCategory: "any",
      assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 4 }]
    });
  }

  // 2KB Buffer in Query Params
  if (queryParams.length > 0) {
    const longVal = "Q".repeat(2000);
    const mutatedQuery = queryParams.map((q) => ({ ...q, value: longVal }));
    tests.push({
      requestId: request.id,
      name: `${request.name} - 2KB Query Parameter Buffer Overflow`,
      description: "Resilience: Injects 2KB character buffer across all query parameters.",
      source: "generated",
      mutationType: "overflow_payload",
      mutationDescription: "Injected 2KB buffer into query parameters",
      queryParams: mutatedQuery,
      body: request.body,
      enabled: true,
      category: "overflow_payload",
      tag: "Query Buffer Overflow",
      expectedStatusCategory: "any",
      assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 4 }]
    });
  }

  // 500-byte Buffer in Path Params
  if (pathParams.length > 0) {
    const longPath = "P".repeat(500);
    const mutatedPath = pathParams.map((p) => ({ ...p, value: longPath }));
    tests.push({
      requestId: request.id,
      name: `${request.name} - 500B Path Parameter Buffer Overflow`,
      description: "Resilience: Injects 500-byte string buffer into path parameters to test URL length limits.",
      source: "generated",
      mutationType: "overflow_payload",
      mutationDescription: "Injected 500-byte buffer into path parameters",
      pathParams: mutatedPath,
      body: request.body,
      enabled: true,
      category: "overflow_payload",
      tag: "Path Buffer Overflow",
      expectedStatusCategory: "any",
      assertions: [{ id: makeLocalAssertionId(), type: "response_time_under", maxMs: maxMs * 4 }]
    });
  }

  return tests;
}
