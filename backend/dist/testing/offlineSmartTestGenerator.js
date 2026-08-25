import crypto from "node:crypto";
import { inferShallowJsonSchema } from "./testGenerator.js";
/** Known semantic patterns to recognize in field names. */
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
export function detectFieldSemantic(fieldName) {
    for (const [semantic, regex] of Object.entries(SEMANTIC_PATTERNS)) {
        if (regex.test(fieldName)) {
            return semantic;
        }
    }
    return null;
}
function makeAssertionId() {
    return crypto.randomUUID();
}
function tryParseJson(text) {
    try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            return parsed;
        }
        return null;
    }
    catch {
        return null;
    }
}
/**
 * Offline Smart Test Generator (Rule-Based Intelligence Engine).
 * 100% deterministic and runs locally with zero external network or cloud dependencies.
 * Comprehensively covers URL Path Params, Query Params, Headers, Cookies, Request Body, and Schemas.
 */
export class OfflineSmartTestGenerator {
    /**
     * Generates a complete test suite analyzing Method, URL, Query/Path Params, Headers, Cookies, Body, Schema, and SLA.
     */
    static generate(request, options = {}) {
        const tests = [];
        const includeValid = options.includeValid !== false;
        const includeInvalid = options.includeInvalid !== false;
        const maxMs = request.expectedResponseTimeMs || 1000;
        const parsedJsonBody = request.body.mode === "json" ? tryParseJson(request.body.content) : null;
        const formFields = request.body.mode === "form-urlencoded" || request.body.mode === "multipart"
            ? request.body.fields.filter((f) => f.enabled)
            : [];
        const queryParams = request.queryParams.filter((q) => q.enabled);
        const pathParams = request.pathParams;
        const headers = request.headers.filter((h) => h.enabled);
        // ==========================================
        // 1. VALID TEST GENERATION
        // ==========================================
        if (includeValid) {
            // 1.1 Normal Baseline Request
            const baselineExpectedStatus = request.validResponseExample?.expectedStatusCode ?? (request.method === "POST" ? 201 : 200);
            const baselineAssertions = [
                { id: makeAssertionId(), type: "status_code_equals", expectedStatusCode: baselineExpectedStatus },
                { id: makeAssertionId(), type: "response_time_under", maxMs }
            ];
            if (request.validResponseExample?.expectedContentType) {
                baselineAssertions.push({
                    id: makeAssertionId(),
                    type: "header_contains",
                    headerName: "content-type",
                    expectedSubstring: request.validResponseExample.expectedContentType,
                    caseSensitive: false
                });
            }
            if (request.validResponseExample?.body) {
                const schema = inferShallowJsonSchema(request.validResponseExample.body);
                if (schema) {
                    baselineAssertions.push({ id: makeAssertionId(), type: "body_json_schema", schema });
                }
            }
            tests.push({
                requestId: request.id,
                name: `${request.name} - Valid Request (Baseline)`,
                description: `Valid: Dispatches base request and asserts HTTP ${baselineExpectedStatus} within ${maxMs}ms SLA.`,
                source: "generated",
                mutationType: "none",
                mutationDescription: "Base request without mutations",
                body: request.body,
                enabled: true,
                category: "valid_baseline",
                tag: "Valid Baseline",
                expectedStatusCategory: "2xx",
                assertions: baselineAssertions
            });
            // 1.2 Minimum Valid Boundary Values (Body & Params)
            if (parsedJsonBody && Object.keys(parsedJsonBody).length > 0) {
                const minValidBody = {};
                for (const [key, val] of Object.entries(parsedJsonBody)) {
                    const semantic = detectFieldSemantic(key);
                    if (typeof val === "string") {
                        if (semantic === "email")
                            minValidBody[key] = "a@b.co";
                        else if (semantic === "phone")
                            minValidBody[key] = "+1000000000";
                        else
                            minValidBody[key] = "a";
                    }
                    else if (typeof val === "number") {
                        if (semantic === "age" || semantic === "price" || semantic === "quantity")
                            minValidBody[key] = 1;
                        else
                            minValidBody[key] = 1;
                    }
                    else if (typeof val === "boolean") {
                        minValidBody[key] = false;
                    }
                    else {
                        minValidBody[key] = val;
                    }
                }
                tests.push({
                    requestId: request.id,
                    name: `${request.name} - Valid: Minimum Boundary Values`,
                    description: "Valid: Exercises minimum allowable string lengths and lowest positive values.",
                    source: "generated",
                    mutationType: "custom",
                    mutationDescription: "Supplied minimum valid boundary values",
                    body: { mode: "json", content: JSON.stringify(minValidBody, null, 2) },
                    enabled: true,
                    category: "valid_boundary",
                    tag: "Valid Minimums",
                    expectedStatusCategory: "2xx",
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                });
                // 1.3 Maximum Valid Boundary Values
                const maxValidBody = {};
                for (const [key, val] of Object.entries(parsedJsonBody)) {
                    const semantic = detectFieldSemantic(key);
                    if (typeof val === "string") {
                        if (semantic === "email")
                            maxValidBody[key] = "very.long.valid.email.address.testing@domain.subdomain.org";
                        else if (semantic === "phone")
                            maxValidBody[key] = "+15551234567890";
                        else
                            maxValidBody[key] = "A".repeat(128);
                    }
                    else if (typeof val === "number") {
                        if (semantic === "age")
                            maxValidBody[key] = 120;
                        else if (semantic === "price")
                            maxValidBody[key] = 99999.99;
                        else
                            maxValidBody[key] = 100000;
                    }
                    else if (typeof val === "boolean") {
                        maxValidBody[key] = true;
                    }
                    else {
                        maxValidBody[key] = val;
                    }
                }
                tests.push({
                    requestId: request.id,
                    name: `${request.name} - Valid: Maximum Boundary Values`,
                    description: "Valid: Exercises maximum allowable string lengths and high valid numeric boundaries.",
                    source: "generated",
                    mutationType: "custom",
                    mutationDescription: "Supplied maximum valid boundary values",
                    body: { mode: "json", content: JSON.stringify(maxValidBody, null, 2) },
                    enabled: true,
                    category: "valid_boundary",
                    tag: "Valid Maximums",
                    expectedStatusCategory: "2xx",
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                });
            }
            // Valid boundary values for Query Parameters
            if (queryParams.length > 0) {
                const minQueryParams = queryParams.map((q) => {
                    const semantic = detectFieldSemantic(q.name);
                    if (semantic === "quantity" || /^\d+$/.test(q.value))
                        return { ...q, value: "1" };
                    return q;
                });
                tests.push({
                    requestId: request.id,
                    name: `${request.name} - Valid: Minimum Query Boundaries`,
                    description: "Valid: Sets lowest positive boundary values for query parameters (e.g. limit=1, page=1).",
                    source: "generated",
                    mutationType: "custom",
                    mutationDescription: "Supplied minimum valid query parameters",
                    queryParams: minQueryParams,
                    body: request.body,
                    enabled: true,
                    category: "valid_boundary",
                    tag: "Valid Minimum Query",
                    expectedStatusCategory: "2xx",
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                });
            }
        }
        // ==========================================
        // 2. INVALID / FUZZING TEST GENERATION
        // ==========================================
        if (includeInvalid) {
            // 2.1 MISSING REQUIRED FIELDS, PARAMS & AUTH
            // 2.1.1 Body missing fields
            if (parsedJsonBody && Object.keys(parsedJsonBody).length > 0) {
                for (const fieldName of Object.keys(parsedJsonBody)) {
                    const mutated = { ...parsedJsonBody };
                    delete mutated[fieldName];
                    tests.push({
                        requestId: request.id,
                        name: `${request.name} - Missing Field: '${fieldName}'`,
                        description: `Invalid: Omits required field '${fieldName}'. Server should reject with 4xx rather than 500 crash.`,
                        source: "generated",
                        mutationType: "removed_fields",
                        mutationDescription: `Omitted property: ${fieldName}`,
                        body: { mode: "json", content: JSON.stringify(mutated, null, 2) },
                        enabled: true,
                        category: "missing_fields",
                        tag: "Missing Field",
                        expectedStatusCategory: "4xx",
                        assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                    });
                }
                // Empty JSON Object {}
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
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                });
            }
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
                        body: { mode: request.body.mode, fields: mutatedFields },
                        enabled: true,
                        category: "missing_fields",
                        tag: "Missing Form Field",
                        expectedStatusCategory: "4xx",
                        assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                    });
                }
            }
            // 2.1.2 Query Params removal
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
                        assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                    });
                }
            }
            // 2.1.3 Path Params empty value
            if (pathParams.length > 0) {
                for (const param of pathParams) {
                    const mutatedPathParams = pathParams.map((p) => (p.name === param.name ? { ...p, value: "" } : p));
                    tests.push({
                        requestId: request.id,
                        name: `${request.name} - Empty Path Param: '${param.name}'`,
                        description: `Invalid: Supplies empty string for path parameter '${param.name}'. Server should reject with 404/400.`,
                        source: "generated",
                        mutationType: "removed_fields",
                        mutationDescription: `Set path parameter '${param.name}' to empty string`,
                        pathParams: mutatedPathParams,
                        body: request.body,
                        enabled: true,
                        category: "missing_fields",
                        tag: "Empty Path Param",
                        expectedStatusCategory: "4xx",
                        assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                    });
                }
            }
            // 2.1.4 Missing Authorization Header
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
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                });
            }
            // 2.2 TYPE MISMATCH & CORRUPTION (Body & Query)
            if (parsedJsonBody) {
                for (const [key, val] of Object.entries(parsedJsonBody)) {
                    let corruptedValue;
                    let label = "";
                    if (typeof val === "string") {
                        corruptedValue = [1, 2, 3];
                        label = "Array for String";
                    }
                    else if (typeof val === "number") {
                        corruptedValue = "not_a_valid_number_string";
                        label = "String for Number";
                    }
                    else if (typeof val === "boolean") {
                        corruptedValue = { nested_object: true };
                        label = "Object for Boolean";
                    }
                    else {
                        corruptedValue = 12345;
                        label = "Number for Object/Array";
                    }
                    const mutated = { ...parsedJsonBody, [key]: corruptedValue };
                    tests.push({
                        requestId: request.id,
                        name: `${request.name} - Type Mismatch: '${key}' (${label})`,
                        description: `Invalid Type: Injects ${label} on property '${key}'.`,
                        source: "generated",
                        mutationType: "type_mutation",
                        mutationDescription: `Injected ${label} into field '${key}'`,
                        body: { mode: "json", content: JSON.stringify(mutated, null, 2) },
                        enabled: true,
                        category: "type_mismatch",
                        tag: "Type Mismatch",
                        expectedStatusCategory: "4xx",
                        assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                    });
                    // Null value for field
                    const nullMutated = { ...parsedJsonBody, [key]: null };
                    tests.push({
                        requestId: request.id,
                        name: `${request.name} - Null Value: '${key}'`,
                        description: `Invalid: Sets field '${key}' to null.`,
                        source: "generated",
                        mutationType: "type_mutation",
                        mutationDescription: `Passed null value for field '${key}'`,
                        body: { mode: "json", content: JSON.stringify(nullMutated, null, 2) },
                        enabled: true,
                        category: "type_mismatch",
                        tag: "Null Field",
                        expectedStatusCategory: "4xx",
                        assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                    });
                }
            }
            // Query param type corruption
            if (queryParams.length > 0) {
                for (const param of queryParams) {
                    const isNum = /id|page|limit|offset|count|size|price|age/i.test(param.name) || /^\d+$/.test(param.value);
                    if (isNum) {
                        const mutatedQuery = queryParams.map((q) => q.name === param.name ? { ...q, value: "not_a_valid_number" } : q);
                        tests.push({
                            requestId: request.id,
                            name: `${request.name} - Type Mismatch: Query '${param.name}' (String for Number)`,
                            description: `Invalid Type: Passes string 'not_a_valid_number' for numeric query parameter '${param.name}'.`,
                            source: "generated",
                            mutationType: "type_mutation",
                            mutationDescription: `Passed string for numeric query parameter '${param.name}'`,
                            queryParams: mutatedQuery,
                            body: request.body,
                            enabled: true,
                            category: "type_mismatch",
                            tag: "Query Type Mismatch",
                            expectedStatusCategory: "4xx",
                            assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                        });
                    }
                }
            }
            // 2.3 NUMERIC BOUNDARY & VALUE VIOLATIONS (Body, Path, Query)
            if (parsedJsonBody) {
                for (const [key, val] of Object.entries(parsedJsonBody)) {
                    const semantic = detectFieldSemantic(key);
                    const isNumeric = typeof val === "number" || semantic === "age" || semantic === "price" || semantic === "quantity" || semantic === "id";
                    if (isNumeric) {
                        // Negative Number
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
                            assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                        });
                        // Zero Value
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
                            tag: "Zero Boundary",
                            expectedStatusCategory: "4xx",
                            assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                        });
                        // Extreme Numeric Overflow
                        const maxMutated = { ...parsedJsonBody, [key]: Number.MAX_SAFE_INTEGER };
                        tests.push({
                            requestId: request.id,
                            name: `${request.name} - Number Overflow: '${key}' (MAX_SAFE_INTEGER)`,
                            description: `Overflow: Injects MAX_SAFE_INTEGER (${Number.MAX_SAFE_INTEGER}) into '${key}'.`,
                            source: "generated",
                            mutationType: "overflow_payload",
                            mutationDescription: `Injected MAX_SAFE_INTEGER into '${key}'`,
                            body: { mode: "json", content: JSON.stringify(maxMutated, null, 2) },
                            enabled: true,
                            category: "boundary_numbers",
                            tag: "Numeric Overflow",
                            expectedStatusCategory: "4xx",
                            assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 3 }]
                        });
                    }
                }
            }
            // Path Param numeric violations
            if (pathParams.length > 0) {
                for (const param of pathParams) {
                    const isNum = /id|page|order|user|item|product|account/i.test(param.name) || /^\d+$/.test(param.value);
                    if (isNum) {
                        // Negative path param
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
                            assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                        });
                        // Zero path param
                        const mutatedZero = pathParams.map((p) => (p.name === param.name ? { ...p, value: "0" } : p));
                        tests.push({
                            requestId: request.id,
                            name: `${request.name} - Zero Path Param: '${param.name}' (0)`,
                            description: `Boundary: Injects 0 into path parameter '${param.name}'.`,
                            source: "generated",
                            mutationType: "overflow_payload",
                            mutationDescription: `Set path parameter '${param.name}' to 0`,
                            pathParams: mutatedZero,
                            body: request.body,
                            enabled: true,
                            category: "boundary_numbers",
                            tag: "Zero Path ID",
                            expectedStatusCategory: "4xx",
                            assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                        });
                    }
                }
            }
            // Query Param numeric violations
            if (queryParams.length > 0) {
                for (const param of queryParams) {
                    const isNum = /id|page|limit|offset|count|size|price|age/i.test(param.name) || /^\d+$/.test(param.value);
                    if (isNum) {
                        // Negative query param
                        const mutatedNeg = queryParams.map((q) => (q.name === param.name ? { ...q, value: "-1" } : q));
                        tests.push({
                            requestId: request.id,
                            name: `${request.name} - Negative Query Param: '${param.name}' (-1)`,
                            description: `Boundary: Sets query parameter '${param.name}' to negative number -1.`,
                            source: "generated",
                            mutationType: "overflow_payload",
                            mutationDescription: `Set query param '${param.name}' to -1`,
                            queryParams: mutatedNeg,
                            body: request.body,
                            enabled: true,
                            category: "boundary_numbers",
                            tag: "Negative Query Number",
                            expectedStatusCategory: "4xx",
                            assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                        });
                        // Extreme pagination query overflow
                        const mutatedMax = queryParams.map((q) => (q.name === param.name ? { ...q, value: "999999999" } : q));
                        tests.push({
                            requestId: request.id,
                            name: `${request.name} - Numeric Query Overflow: '${param.name}' (999999999)`,
                            description: `Boundary: Sets query parameter '${param.name}' to extreme boundary 999999999.`,
                            source: "generated",
                            mutationType: "overflow_payload",
                            mutationDescription: `Set query param '${param.name}' to 999999999`,
                            queryParams: mutatedMax,
                            body: request.body,
                            enabled: true,
                            category: "boundary_numbers",
                            tag: "Query Overflow",
                            expectedStatusCategory: "4xx",
                            assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                        });
                    }
                }
            }
            // 2.4 SEMANTIC FORMAT VIOLATIONS (Email, UUID, IDs, Strings)
            if (parsedJsonBody) {
                for (const [key, val] of Object.entries(parsedJsonBody)) {
                    const semantic = detectFieldSemantic(key);
                    if (typeof val === "string" || semantic === "email" || semantic === "username") {
                        // Empty String ""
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
                            assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                        });
                        // Whitespace String "   "
                        const wsMutated = { ...parsedJsonBody, [key]: "   " };
                        tests.push({
                            requestId: request.id,
                            name: `${request.name} - Whitespace String: '${key}' ("   ")`,
                            description: `Format: Sets '${key}' to whitespace only.`,
                            source: "generated",
                            mutationType: "type_mutation",
                            mutationDescription: `Set '${key}' to whitespace "   "`,
                            body: { mode: "json", content: JSON.stringify(wsMutated, null, 2) },
                            enabled: true,
                            category: "semantic_format",
                            tag: "Whitespace String",
                            expectedStatusCategory: "4xx",
                            assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                        });
                    }
                    if (semantic === "email") {
                        const malformedEmailMutated = { ...parsedJsonBody, [key]: "plainaddress-not-an-email" };
                        tests.push({
                            requestId: request.id,
                            name: `${request.name} - Malformed Email: '${key}'`,
                            description: `Semantic: Injects invalid email format without '@' into '${key}'.`,
                            source: "generated",
                            mutationType: "type_mutation",
                            mutationDescription: `Injected malformed email format into '${key}'`,
                            body: { mode: "json", content: JSON.stringify(malformedEmailMutated, null, 2) },
                            enabled: true,
                            category: "semantic_format",
                            tag: "Malformed Email",
                            expectedStatusCategory: "4xx",
                            assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                        });
                    }
                    if (semantic === "uuid") {
                        const invalidUuidMutated = { ...parsedJsonBody, [key]: "invalid-uuid-12345" };
                        tests.push({
                            requestId: request.id,
                            name: `${request.name} - Invalid UUID: '${key}'`,
                            description: `Semantic: Injects non-UUID string into '${key}'.`,
                            source: "generated",
                            mutationType: "type_mutation",
                            mutationDescription: `Injected non-UUID string into '${key}'`,
                            body: { mode: "json", content: JSON.stringify(invalidUuidMutated, null, 2) },
                            enabled: true,
                            category: "semantic_format",
                            tag: "Invalid UUID",
                            expectedStatusCategory: "4xx",
                            assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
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
                            mutationDescription: `Injected non-existent entity ID into '${key}'`,
                            body: { mode: "json", content: JSON.stringify(nonExistentIdMutated, null, 2) },
                            enabled: true,
                            category: "semantic_format",
                            tag: "Non-Existent ID",
                            expectedStatusCategory: "4xx",
                            assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                        });
                    }
                }
            }
            // Semantic non-existent entity ID in Path Params
            if (pathParams.length > 0) {
                for (const param of pathParams) {
                    const mutatedNonExistent = pathParams.map((p) => p.name === param.name ? { ...p, value: "999999999" } : p);
                    tests.push({
                        requestId: request.id,
                        name: `${request.name} - Non-Existent Path ID: '${param.name}' (999999999)`,
                        description: `Semantic: Injects non-existent entity ID 999999999 into path parameter '${param.name}'. Server should return 404 Not Found.`,
                        source: "generated",
                        mutationType: "custom",
                        mutationDescription: `Injected non-existent ID 999999999 into path param '${param.name}'`,
                        pathParams: mutatedNonExistent,
                        body: request.body,
                        enabled: true,
                        category: "semantic_format",
                        tag: "Non-Existent Path ID",
                        expectedStatusCategory: "4xx",
                        assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                    });
                }
            }
            // 2.5 SECURITY, AUTH & INJECTION PROBES (Body, Path Params, Query Params, Headers, Cookies)
            // 2.5.1 Injected Probes in Body
            if (parsedJsonBody) {
                const injectedProbes = {
                    ...parsedJsonBody,
                    __unexpected_security_probe__: "'; DROP TABLE users; -- <script>alert(1)</script>",
                    __privilege_escalation_flag__: true
                };
                tests.push({
                    requestId: request.id,
                    name: `${request.name} - Security: Unexpected Fields & XSS/SQL Probes`,
                    description: "Security: Injects unexpected properties, SQL injection tokens, and XSS probe strings.",
                    source: "generated",
                    mutationType: "added_fields",
                    mutationDescription: "Injected unexpected properties and security probes",
                    body: { mode: "json", content: JSON.stringify(injectedProbes, null, 2) },
                    enabled: true,
                    category: "security_auth",
                    tag: "Security Probes",
                    expectedStatusCategory: "4xx",
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                });
            }
            // 2.5.2 Path Traversal & SQL Injection in Path Params
            if (pathParams.length > 0) {
                for (const param of pathParams) {
                    // Path traversal
                    const mutatedTraversal = pathParams.map((p) => p.name === param.name ? { ...p, value: "../../../etc/passwd" } : p);
                    tests.push({
                        requestId: request.id,
                        name: `${request.name} - Path Traversal Probe: '${param.name}'`,
                        description: `Security: Injects path traversal probe '../../../etc/passwd' into path parameter '${param.name}'.`,
                        source: "generated",
                        mutationType: "added_fields",
                        mutationDescription: `Injected path traversal probe into path param '${param.name}'`,
                        pathParams: mutatedTraversal,
                        body: request.body,
                        enabled: true,
                        category: "security_auth",
                        tag: "Path Traversal Probe",
                        expectedStatusCategory: "4xx",
                        assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                    });
                    // SQL probe
                    const mutatedSql = pathParams.map((p) => p.name === param.name ? { ...p, value: "1' OR '1'='1" } : p);
                    tests.push({
                        requestId: request.id,
                        name: `${request.name} - SQL Injection Probe: Path '${param.name}'`,
                        description: `Security: Injects SQL injection tokens \"1' OR '1'='1\" into path parameter '${param.name}'.`,
                        source: "generated",
                        mutationType: "added_fields",
                        mutationDescription: `Injected SQL probe into path param '${param.name}'`,
                        pathParams: mutatedSql,
                        body: request.body,
                        enabled: true,
                        category: "security_auth",
                        tag: "Path SQL Probe",
                        expectedStatusCategory: "4xx",
                        assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                    });
                }
            }
            // 2.5.3 SQL & XSS Probes and Admin Query Injections
            if (queryParams.length > 0) {
                for (const param of queryParams) {
                    const mutatedSql = queryParams.map((q) => q.name === param.name ? { ...q, value: "' OR '1'='1' --" } : q);
                    tests.push({
                        requestId: request.id,
                        name: `${request.name} - SQL Injection Probe: Query '${param.name}'`,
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
                        assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                    });
                    const mutatedXss = queryParams.map((q) => q.name === param.name ? { ...q, value: "<script>alert('XSS')</script>" } : q);
                    tests.push({
                        requestId: request.id,
                        name: `${request.name} - XSS Injection Probe: Query '${param.name}'`,
                        description: `Security: Injects script tags and XSS probe into query parameter '${param.name}'.`,
                        source: "generated",
                        mutationType: "added_fields",
                        mutationDescription: `Injected XSS probe into query param '${param.name}'`,
                        queryParams: mutatedXss,
                        body: request.body,
                        enabled: true,
                        category: "security_auth",
                        tag: "Query XSS Probe",
                        expectedStatusCategory: "4xx",
                        assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                    });
                }
                // Injected administrative query params
                const injectedAdminQuery = [
                    ...queryParams,
                    { id: makeAssertionId(), name: "__admin", value: "true", enabled: true, required: false, type: "string" },
                    { id: makeAssertionId(), name: "role", value: "superuser", enabled: true, required: false, type: "string" }
                ];
                tests.push({
                    requestId: request.id,
                    name: `${request.name} - Injected Admin Privilege Query Parameters`,
                    description: "Security: Injects unexpected administrative parameters (?__admin=true&role=superuser) to test authorization strictness.",
                    source: "generated",
                    mutationType: "added_fields",
                    mutationDescription: "Injected admin query parameters '?__admin=true&role=superuser'",
                    queryParams: injectedAdminQuery,
                    body: request.body,
                    enabled: true,
                    category: "security_auth",
                    tag: "Admin Query Injection",
                    expectedStatusCategory: "4xx",
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                });
            }
            // 2.5.4 Cookies & Auth Header Tampering
            // Cookie tampering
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
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                });
            }
            else {
                // Injected privilege cookie probe
                tests.push({
                    requestId: request.id,
                    name: `${request.name} - Injected Privilege Cookie Probe`,
                    description: "Security/Auth: Sends forged administrative session cookie to verify session validation.",
                    source: "generated",
                    mutationType: "added_fields",
                    mutationDescription: "Injected Cookie header 'session_id=forged_admin; role=admin'",
                    headers: [
                        ...headers,
                        { id: makeAssertionId(), name: "Cookie", value: "session_id=forged_admin; role=admin", enabled: true }
                    ],
                    body: request.body,
                    enabled: true,
                    category: "security_auth",
                    tag: "Cookie Injection",
                    expectedStatusCategory: "4xx",
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                });
            }
            // Authorization header tampering
            if (authHeader) {
                const tamperedAuth = headers.map((h) => h.name.toLowerCase() === "authorization"
                    ? { ...h, value: "Bearer invalid_expired_forged_token_99999" }
                    : h);
                tests.push({
                    requestId: request.id,
                    name: `${request.name} - Invalid / Forged Bearer Token`,
                    description: "Auth: Passes invalid/forged Bearer token in Authorization header. Server should return 401.",
                    source: "generated",
                    mutationType: "type_mutation",
                    mutationDescription: "Replaced Bearer token with forged string",
                    headers: tamperedAuth,
                    body: request.body,
                    enabled: true,
                    category: "security_auth",
                    tag: "Forged Bearer Token",
                    expectedStatusCategory: "4xx",
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                });
            }
            // 2.6 PROTOCOL & MALFORMED PAYLOADS
            if (request.body.mode === "json") {
                // Broken JSON Syntax
                tests.push({
                    requestId: request.id,
                    name: `${request.name} - Malformed JSON Syntax`,
                    description: "Protocol: Sends broken JSON syntax (`{ \"broken\": `). Server should return 400 Bad Request.",
                    source: "generated",
                    mutationType: "custom",
                    mutationDescription: "Malformed JSON syntax",
                    body: { mode: "raw", content: '{\n  "corrupted": \n', contentType: "application/json" },
                    enabled: true,
                    category: "headers_protocol",
                    tag: "Malformed JSON",
                    expectedStatusCategory: "4xx",
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 2 }]
                });
            }
            // 2.7 BUFFER OVERFLOW PAYLOADS (Body, Query, Path)
            // 10KB Buffer Overflow Payload in Body
            if (request.body.mode === "json") {
                const overflowBuffer = "A".repeat(10000);
                let bufferBodyContent = "";
                if (parsedJsonBody) {
                    const mutated = {};
                    for (const [k, v] of Object.entries(parsedJsonBody)) {
                        mutated[k] = typeof v === "string" ? overflowBuffer : v;
                    }
                    mutated["__overflow_buffer__"] = overflowBuffer;
                    bufferBodyContent = JSON.stringify(mutated, null, 2);
                }
                else {
                    bufferBodyContent = JSON.stringify({ overflow: overflowBuffer });
                }
                tests.push({
                    requestId: request.id,
                    name: `${request.name} - 10KB Payload Overflow`,
                    description: "Resilience: Injects 10KB character buffer to test server payload parsing resilience.",
                    source: "generated",
                    mutationType: "overflow_payload",
                    mutationDescription: "Injected 10KB repetitive character buffer",
                    body: { mode: "json", content: bufferBodyContent },
                    enabled: true,
                    category: "overflow_payload",
                    tag: "Buffer Overflow",
                    expectedStatusCategory: "any",
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 4 }]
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
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 4 }]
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
                    assertions: [{ id: makeAssertionId(), type: "response_time_under", maxMs: maxMs * 4 }]
                });
            }
        }
        // Filter by requested categories if specified
        if (options.categories && options.categories.length > 0) {
            const allowedCategories = new Set(options.categories);
            return tests.filter((t) => allowedCategories.has(t.category));
        }
        return tests;
    }
}
//# sourceMappingURL=offlineSmartTestGenerator.js.map