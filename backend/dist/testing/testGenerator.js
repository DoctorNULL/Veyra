import crypto from "node:crypto";
import { OfflineSmartTestGenerator } from "./offlineSmartTestGenerator.js";
export { OfflineSmartTestGenerator } from "./offlineSmartTestGenerator.js";
function jsonSchemaType(value) {
    if (value === null)
        return "null";
    if (Array.isArray(value))
        return "array";
    switch (typeof value) {
        case "number":
            return Number.isInteger(value) ? "integer" : "number";
        case "boolean":
            return "boolean";
        case "object":
            return "object";
        default:
            return "string";
    }
}
/**
 * Infers a shallow JSON Schema from an example body: top-level keys only.
 */
export function inferShallowJsonSchema(bodyText) {
    let parsed;
    try {
        parsed = JSON.parse(bodyText);
    }
    catch {
        return null;
    }
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        return null;
    }
    const entries = Object.entries(parsed);
    const properties = {};
    for (const [key, value] of entries) {
        properties[key] = { type: jsonSchemaType(value) };
    }
    return {
        type: "object",
        properties,
        required: entries.map(([key]) => key)
    };
}
/** Parse JSON safely or return null. */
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
 * Baseline test cases (Status code, Content-Type, and Schema assertions).
 * Requires validResponseExample. Returns [] when request has none.
 */
export function generateBaselineTestCases(request) {
    const example = request.validResponseExample;
    if (!example) {
        return [];
    }
    const assertions = [
        {
            id: crypto.randomUUID(),
            type: "status_code_equals",
            expectedStatusCode: example.expectedStatusCode
        },
        {
            id: crypto.randomUUID(),
            type: "header_contains",
            headerName: "content-type",
            expectedSubstring: example.expectedContentType,
            caseSensitive: false
        }
    ];
    const schema = inferShallowJsonSchema(example.body);
    if (schema) {
        assertions.push({
            id: crypto.randomUUID(),
            type: "body_json_schema",
            schema
        });
    }
    return [
        {
            requestId: request.id,
            name: `Generated: ${request.name}`,
            description: "Auto-generated from the request's valid response example.",
            source: "generated",
            mutationType: "none",
            mutationDescription: "Baseline request",
            body: request.body,
            enabled: request.destructiveness === "safe",
            assertions
        }
    ];
}
/**
 * Removing Data test cases (Omit required top-level JSON fields one by one, empty payloads, query params, path params, auth headers).
 */
export function generateRemovedFieldTestCases(request) {
    const cases = [];
    const enabled = request.destructiveness === "safe";
    const maxMs = (request.expectedResponseTimeMs || 1000) * 2;
    // 1. JSON Body mutations
    if (request.body.mode === "json" && request.body.content) {
        const parsed = tryParseJson(request.body.content);
        if (parsed) {
            const keys = Object.keys(parsed);
            // Mutate each key by removing it
            for (const key of keys) {
                const mutated = { ...parsed };
                delete mutated[key];
                cases.push({
                    requestId: request.id,
                    name: `${request.name} - Missing '${key}'`,
                    description: `Negative Test: Omits required property '${key}' to verify validation handling.`,
                    source: "generated",
                    mutationType: "removed_fields",
                    mutationDescription: `Removed top-level field '${key}' from JSON payload.`,
                    body: {
                        mode: "json",
                        content: JSON.stringify(mutated, null, 2)
                    },
                    enabled,
                    assertions: [
                        {
                            id: crypto.randomUUID(),
                            type: "response_time_under",
                            maxMs
                        }
                    ]
                });
            }
            // Empty object payload
            cases.push({
                requestId: request.id,
                name: `${request.name} - Empty JSON Body`,
                description: "Negative Test: Sends empty JSON payload '{}' to verify payload requirement.",
                source: "generated",
                mutationType: "empty_payload",
                mutationDescription: "Sent empty JSON object '{}'.",
                body: {
                    mode: "json",
                    content: "{}"
                },
                enabled,
                assertions: [
                    {
                        id: crypto.randomUUID(),
                        type: "response_time_under",
                        maxMs
                    }
                ]
            });
        }
    }
    else if ((request.body.mode === "form-urlencoded" || request.body.mode === "multipart") &&
        request.body.fields.length > 0) {
        // Form fields removal
        for (const field of request.body.fields) {
            if (!field.name)
                continue;
            const mutatedFields = request.body.fields.filter((f) => f.name !== field.name);
            cases.push({
                requestId: request.id,
                name: `${request.name} - Missing Field '${field.name}'`,
                description: `Negative Test: Omits form field '${field.name}' to verify parameter validation.`,
                source: "generated",
                mutationType: "removed_fields",
                mutationDescription: `Removed form field '${field.name}'.`,
                body: {
                    mode: request.body.mode,
                    fields: mutatedFields
                },
                enabled,
                assertions: [
                    {
                        id: crypto.randomUUID(),
                        type: "response_time_under",
                        maxMs
                    }
                ]
            });
        }
    }
    // 2. Query Parameters removal
    if (request.queryParams.length > 0) {
        for (const param of request.queryParams) {
            if (!param.name)
                continue;
            const mutatedQueryParams = request.queryParams.filter((q) => q.name !== param.name);
            cases.push({
                requestId: request.id,
                name: `${request.name} - Missing Query Param '${param.name}'`,
                description: `Negative Test: Omits query parameter '${param.name}' to test default/missing handling.`,
                source: "generated",
                mutationType: "removed_fields",
                mutationDescription: `Omitted query parameter '${param.name}'.`,
                queryParams: mutatedQueryParams,
                body: request.body,
                enabled,
                assertions: [
                    {
                        id: crypto.randomUUID(),
                        type: "response_time_under",
                        maxMs
                    }
                ]
            });
        }
    }
    // 3. Path Parameters removal (empty value)
    if (request.pathParams.length > 0) {
        for (const param of request.pathParams) {
            if (!param.name)
                continue;
            const mutatedPathParams = request.pathParams.map((p) => p.name === param.name ? { ...p, value: "" } : p);
            cases.push({
                requestId: request.id,
                name: `${request.name} - Empty Path Param '${param.name}'`,
                description: `Negative Test: Passes empty path parameter '${param.name}' to test route validation.`,
                source: "generated",
                mutationType: "removed_fields",
                mutationDescription: `Set path parameter '${param.name}' to empty string.`,
                pathParams: mutatedPathParams,
                body: request.body,
                enabled,
                assertions: [
                    {
                        id: crypto.randomUUID(),
                        type: "response_time_under",
                        maxMs
                    }
                ]
            });
        }
    }
    // 4. Headers / Auth removal
    const authHeader = request.headers.find((h) => h.name.toLowerCase() === "authorization");
    if (authHeader && authHeader.enabled) {
        cases.push({
            requestId: request.id,
            name: `${request.name} - Missing Authorization Header`,
            description: "Negative Test: Dispatches request without Authorization header to test authentication enforcement.",
            source: "generated",
            mutationType: "removed_fields",
            mutationDescription: "Omitted Authorization header.",
            headers: request.headers.filter((h) => h.name.toLowerCase() !== "authorization"),
            body: request.body,
            enabled,
            assertions: [
                {
                    id: crypto.randomUUID(),
                    type: "response_time_under",
                    maxMs
                }
            ]
        });
    }
    return cases;
}
/**
 * Adding Data & Fuzzing test cases (Inject unexpected properties, wrong data types, injection probes, cookie tampering, param fuzzing).
 */
export function generateAddedFieldTestCases(request) {
    const cases = [];
    const enabled = request.destructiveness === "safe";
    const maxMs = (request.expectedResponseTimeMs || 1000) * 2;
    // 1. JSON Body Mutations
    if (request.body.mode === "json" && request.body.content) {
        const parsed = tryParseJson(request.body.content);
        if (parsed) {
            // 1.1 Injected unexpected extra fields
            const withExtra = {
                ...parsed,
                __unexpected_extra_property__: "fuzz_test_probe_value",
                isAdmin: true,
                role: "superuser"
            };
            cases.push({
                requestId: request.id,
                name: `${request.name} - Unexpected Extra Fields`,
                description: "Resilience Test: Injects unexpected properties (__unexpected_extra_property__, isAdmin) to verify schema strictness.",
                source: "generated",
                mutationType: "added_fields",
                mutationDescription: "Injected unexpected properties '__unexpected_extra_property__' and 'isAdmin'.",
                body: {
                    mode: "json",
                    content: JSON.stringify(withExtra, null, 2)
                },
                enabled,
                assertions: [
                    {
                        id: crypto.randomUUID(),
                        type: "response_time_under",
                        maxMs
                    }
                ]
            });
            // 1.2 Type mutation (wrong types: array for string, null, negative numbers)
            const withTypeMutations = {};
            for (const [k, v] of Object.entries(parsed)) {
                if (typeof v === "string") {
                    withTypeMutations[k] = [1, 2, 3]; // array instead of string
                }
                else if (typeof v === "number") {
                    withTypeMutations[k] = "invalid_numeric_string"; // string instead of number
                }
                else if (typeof v === "boolean") {
                    withTypeMutations[k] = 999;
                }
                else {
                    withTypeMutations[k] = null;
                }
            }
            cases.push({
                requestId: request.id,
                name: `${request.name} - Type Mismatch Mutation`,
                description: "Resilience Test: Supplies corrupted/mismatched data types for all payload keys to verify type handling.",
                source: "generated",
                mutationType: "type_mutation",
                mutationDescription: "Corrupted value types (array for strings, strings for numbers, nulls).",
                body: {
                    mode: "json",
                    content: JSON.stringify(withTypeMutations, null, 2)
                },
                enabled,
                assertions: [
                    {
                        id: crypto.randomUUID(),
                        type: "response_time_under",
                        maxMs
                    }
                ]
            });
            // 1.3 Probe and Special Character injection
            const withProbes = {};
            for (const [k, v] of Object.entries(parsed)) {
                if (typeof v === "string") {
                    withProbes[k] = `' OR '1'='1' -- <script>alert(1)</script> \u0000\u001f`;
                }
                else {
                    withProbes[k] = v;
                }
            }
            cases.push({
                requestId: request.id,
                name: `${request.name} - Injection & Special Character Probes`,
                description: "Security/Resilience: Injects SQL/XSS probes and control characters into payload strings.",
                source: "generated",
                mutationType: "added_fields",
                mutationDescription: "Injected probe characters, SQL strings, and script tokens into string fields.",
                body: {
                    mode: "json",
                    content: JSON.stringify(withProbes, null, 2)
                },
                enabled,
                assertions: [
                    {
                        id: crypto.randomUUID(),
                        type: "response_time_under",
                        maxMs
                    }
                ]
            });
        }
    }
    // 2. Query Parameters Fuzzing & Added Admin Query Params
    if (request.queryParams.length > 0) {
        // 2.1 Injected unexpected query params
        const injectedQueryParams = [
            ...request.queryParams,
            { id: crypto.randomUUID(), name: "__unexpected_admin_probe", value: "true", enabled: true, required: false, type: "string" },
            { id: crypto.randomUUID(), name: "role", value: "superuser", enabled: true, required: false, type: "string" }
        ];
        cases.push({
            requestId: request.id,
            name: `${request.name} - Injected Admin & Privilege Query Params`,
            description: "Security/Resilience: Injects unexpected administrative query parameters (__unexpected_admin_probe, role=superuser).",
            source: "generated",
            mutationType: "added_fields",
            mutationDescription: "Injected unexpected administrative query parameters.",
            queryParams: injectedQueryParams,
            body: request.body,
            enabled,
            assertions: [
                {
                    id: crypto.randomUUID(),
                    type: "response_time_under",
                    maxMs
                }
            ]
        });
        // 2.2 Fuzz each query param (SQL/XSS probe, invalid numeric boundary if numeric)
        for (const param of request.queryParams) {
            if (!param.name)
                continue;
            const isNumeric = /id|page|limit|offset|count|size|age|price|amount/i.test(param.name) || /^\d+$/.test(param.value);
            if (isNumeric) {
                // Non-existent ID / Negative value
                const mutatedNeg = request.queryParams.map((q) => q.name === param.name ? { ...q, value: "-1" } : q);
                cases.push({
                    requestId: request.id,
                    name: `${request.name} - Query Param Negative Value: '${param.name}' (-1)`,
                    description: `Boundary Test: Sets query parameter '${param.name}' to -1.`,
                    source: "generated",
                    mutationType: "overflow_payload",
                    mutationDescription: `Set query param '${param.name}' to -1.`,
                    queryParams: mutatedNeg,
                    body: request.body,
                    enabled,
                    assertions: [
                        {
                            id: crypto.randomUUID(),
                            type: "response_time_under",
                            maxMs
                        }
                    ]
                });
                // Non-existent large ID
                const mutatedLarge = request.queryParams.map((q) => q.name === param.name ? { ...q, value: "999999999" } : q);
                cases.push({
                    requestId: request.id,
                    name: `${request.name} - Query Param Non-Existent ID: '${param.name}' (999999999)`,
                    description: `Semantic Test: Injects non-existent ID 999999999 into query param '${param.name}'.`,
                    source: "generated",
                    mutationType: "custom",
                    mutationDescription: `Set query param '${param.name}' to 999999999.`,
                    queryParams: mutatedLarge,
                    body: request.body,
                    enabled,
                    assertions: [
                        {
                            id: crypto.randomUUID(),
                            type: "response_time_under",
                            maxMs
                        }
                    ]
                });
            }
            else {
                // Probe in query param
                const mutatedProbe = request.queryParams.map((q) => q.name === param.name ? { ...q, value: `' OR '1'='1' -- <script>alert(1)</script>` } : q);
                cases.push({
                    requestId: request.id,
                    name: `${request.name} - Query Param SQL/XSS Probe: '${param.name}'`,
                    description: `Security Test: Injects SQL/XSS probe tokens into query param '${param.name}'.`,
                    source: "generated",
                    mutationType: "added_fields",
                    mutationDescription: `Injected SQL/XSS tokens into query param '${param.name}'.`,
                    queryParams: mutatedProbe,
                    body: request.body,
                    enabled,
                    assertions: [
                        {
                            id: crypto.randomUUID(),
                            type: "response_time_under",
                            maxMs
                        }
                    ]
                });
            }
        }
    }
    // 3. Path Parameters Fuzzing (Non-existent ID, Negative ID, Path Traversal, SQL Probes)
    if (request.pathParams.length > 0) {
        for (const param of request.pathParams) {
            if (!param.name)
                continue;
            // 3.1 Non-existent entity ID
            const mutatedNonExistent = request.pathParams.map((p) => p.name === param.name ? { ...p, value: "999999999" } : p);
            cases.push({
                requestId: request.id,
                name: `${request.name} - Path Param Non-Existent ID: '${param.name}' (999999999)`,
                description: `Semantic Test: Injects non-existent ID 999999999 into path parameter '${param.name}'. Expects 404 or 400.`,
                source: "generated",
                mutationType: "custom",
                mutationDescription: `Set path parameter '${param.name}' to non-existent ID 999999999.`,
                pathParams: mutatedNonExistent,
                body: request.body,
                enabled,
                assertions: [
                    {
                        id: crypto.randomUUID(),
                        type: "response_time_under",
                        maxMs
                    }
                ]
            });
            // 3.2 Negative ID / Zero
            const mutatedNeg = request.pathParams.map((p) => p.name === param.name ? { ...p, value: "-1" } : p);
            cases.push({
                requestId: request.id,
                name: `${request.name} - Path Param Negative Value: '${param.name}' (-1)`,
                description: `Boundary Test: Injects negative integer -1 into path parameter '${param.name}'.`,
                source: "generated",
                mutationType: "overflow_payload",
                mutationDescription: `Set path parameter '${param.name}' to -1.`,
                pathParams: mutatedNeg,
                body: request.body,
                enabled,
                assertions: [
                    {
                        id: crypto.randomUUID(),
                        type: "response_time_under",
                        maxMs
                    }
                ]
            });
            // 3.3 Path Traversal Probe
            const mutatedTraversal = request.pathParams.map((p) => p.name === param.name ? { ...p, value: "../../../etc/passwd" } : p);
            cases.push({
                requestId: request.id,
                name: `${request.name} - Path Param Traversal Probe: '${param.name}'`,
                description: `Security Test: Injects path traversal probe '../../../etc/passwd' into '${param.name}'.`,
                source: "generated",
                mutationType: "added_fields",
                mutationDescription: `Injected path traversal probe into '${param.name}'.`,
                pathParams: mutatedTraversal,
                body: request.body,
                enabled,
                assertions: [
                    {
                        id: crypto.randomUUID(),
                        type: "response_time_under",
                        maxMs
                    }
                ]
            });
            // 3.4 SQL Injection Probe in Path Param
            const mutatedSql = request.pathParams.map((p) => p.name === param.name ? { ...p, value: "1' OR '1'='1" } : p);
            cases.push({
                requestId: request.id,
                name: `${request.name} - Path Param SQL Probe: '${param.name}'`,
                description: `Security Test: Injects SQL injection probe \"1' OR '1'='1\" into path parameter '${param.name}'.`,
                source: "generated",
                mutationType: "added_fields",
                mutationDescription: `Injected SQL probe into path parameter '${param.name}'.`,
                pathParams: mutatedSql,
                body: request.body,
                enabled,
                assertions: [
                    {
                        id: crypto.randomUUID(),
                        type: "response_time_under",
                        maxMs
                    }
                ]
            });
        }
    }
    // 4. Cookies & Auth Header Tampering
    const existingCookieHeader = request.headers.find((h) => h.name.toLowerCase() === "cookie");
    const mutatedHeaders = [...request.headers];
    // Injected / Corrupted Cookie
    const cookieHeaderIndex = mutatedHeaders.findIndex((h) => h.name.toLowerCase() === "cookie");
    if (cookieHeaderIndex >= 0) {
        const fuzzedHeaders = [...mutatedHeaders];
        fuzzedHeaders[cookieHeaderIndex] = {
            ...fuzzedHeaders[cookieHeaderIndex],
            value: "session_id=expired_invalid_token_99999; role=admin; is_admin=1"
        };
        cases.push({
            requestId: request.id,
            name: `${request.name} - Tampered & Injected Cookie Header`,
            description: "Security/Auth: Injects tampered session token and elevated role cookie values.",
            source: "generated",
            mutationType: "added_fields",
            mutationDescription: "Tampered session cookie values and injected role=admin cookie.",
            headers: fuzzedHeaders,
            body: request.body,
            enabled,
            assertions: [
                {
                    id: crypto.randomUUID(),
                    type: "response_time_under",
                    maxMs
                }
            ]
        });
    }
    else {
        // Add an injected cookie probe test case
        cases.push({
            requestId: request.id,
            name: `${request.name} - Injected Privilege Cookie Probe`,
            description: "Security Test: Sends injected session and admin role cookies to verify auth strictness.",
            source: "generated",
            mutationType: "added_fields",
            mutationDescription: "Injected cookie header 'session_id=probe_token; role=admin; __privilege=super'.",
            headers: [
                ...request.headers,
                { id: crypto.randomUUID(), name: "Cookie", value: "session_id=probe_token; role=admin; __privilege=super", enabled: true }
            ],
            body: request.body,
            enabled,
            assertions: [
                {
                    id: crypto.randomUUID(),
                    type: "response_time_under",
                    maxMs
                }
            ]
        });
    }
    // Tampered Authorization Bearer Token
    const authHeader = request.headers.find((h) => h.name.toLowerCase() === "authorization");
    if (authHeader) {
        const tamperedAuthHeaders = request.headers.map((h) => h.name.toLowerCase() === "authorization"
            ? { ...h, value: "Bearer invalid_expired_forged_token_12345" }
            : h);
        cases.push({
            requestId: request.id,
            name: `${request.name} - Invalid / Forged Bearer Token`,
            description: "Security Test: Supplies an invalid/expired Bearer token in the Authorization header.",
            source: "generated",
            mutationType: "type_mutation",
            mutationDescription: "Replaced Authorization header with invalid Bearer token.",
            headers: tamperedAuthHeaders,
            body: request.body,
            enabled,
            assertions: [
                {
                    id: crypto.randomUUID(),
                    type: "response_time_under",
                    maxMs
                }
            ]
        });
    }
    return cases;
}
/**
 * Overflowing Data test cases (Large string buffers, extreme integer boundaries, deep object nesting, query and path overflows).
 */
export function generateOverflowTestCases(request) {
    const cases = [];
    const enabled = request.destructiveness === "safe";
    const maxMs = (request.expectedResponseTimeMs || 1000) * 3;
    // 1. Buffer Overflow (10KB repeated string payload)
    const overflowBuffer = "A".repeat(10000);
    let bufferBody;
    if (request.body.mode === "json" && request.body.content) {
        const parsed = tryParseJson(request.body.content);
        if (parsed) {
            const mutated = {};
            for (const [k, v] of Object.entries(parsed)) {
                mutated[k] = typeof v === "string" ? overflowBuffer : v;
            }
            mutated["__overflow_buffer__"] = overflowBuffer;
            bufferBody = { mode: "json", content: JSON.stringify(mutated, null, 2) };
        }
        else {
            bufferBody = { mode: "json", content: JSON.stringify({ overflow: overflowBuffer }) };
        }
    }
    else if (request.body.mode === "raw") {
        bufferBody = { mode: "raw", content: overflowBuffer, contentType: request.body.contentType || "text/plain" };
    }
    else {
        bufferBody = { mode: "json", content: JSON.stringify({ payload: overflowBuffer }) };
    }
    cases.push({
        requestId: request.id,
        name: `${request.name} - String Buffer Overflow (10KB)`,
        description: "Stress/Overflow: Sends a 10KB string payload to test memory limits and buffer handling.",
        source: "generated",
        mutationType: "overflow_payload",
        mutationDescription: "Injected 10KB character buffer into request payload.",
        body: bufferBody,
        enabled,
        assertions: [
            {
                id: crypto.randomUUID(),
                type: "response_time_under",
                maxMs
            }
        ]
    });
    // 2. Numeric Boundary Overflow (MAX_SAFE_INTEGER, negative boundaries)
    if (request.body.mode === "json" && request.body.content) {
        const parsed = tryParseJson(request.body.content);
        if (parsed) {
            const mutatedNumbers = {};
            for (const [k, v] of Object.entries(parsed)) {
                if (typeof v === "number") {
                    mutatedNumbers[k] = Number.MAX_SAFE_INTEGER; // 9007199254740991
                }
                else {
                    mutatedNumbers[k] = v;
                }
            }
            mutatedNumbers["__max_safe_int__"] = Number.MAX_SAFE_INTEGER;
            mutatedNumbers["__extreme_numeric_overflow__"] = "999999999999999999999999999999";
            cases.push({
                requestId: request.id,
                name: `${request.name} - Numeric Boundary Overflow`,
                description: "Resilience: Sends MAX_SAFE_INTEGER and extreme numeric boundaries to detect overflow issues.",
                source: "generated",
                mutationType: "overflow_payload",
                mutationDescription: "Injected MAX_SAFE_INTEGER and extreme numeric boundaries.",
                body: {
                    mode: "json",
                    content: JSON.stringify(mutatedNumbers, null, 2)
                },
                enabled,
                assertions: [
                    {
                        id: crypto.randomUUID(),
                        type: "response_time_under",
                        maxMs
                    }
                ]
            });
            // 3. Deep Object Nesting Overflow (15 levels deep)
            let deepObj = { leaf: "deepest_value" };
            for (let i = 15; i >= 1; i--) {
                deepObj = { [`level_${i}`]: deepObj };
            }
            cases.push({
                requestId: request.id,
                name: `${request.name} - Deep JSON Nesting Overflow`,
                description: "Resilience: Injects 15-level deeply nested JSON object to verify recursion/depth limit handling.",
                source: "generated",
                mutationType: "overflow_payload",
                mutationDescription: "Injected 15-level deeply nested JSON structure.",
                body: {
                    mode: "json",
                    content: JSON.stringify(deepObj, null, 2)
                },
                enabled,
                assertions: [
                    {
                        id: crypto.randomUUID(),
                        type: "response_time_under",
                        maxMs
                    }
                ]
            });
        }
    }
    // 4. Query Params Overflow (Long string & MAX_SAFE_INTEGER)
    if (request.queryParams.length > 0) {
        const longParamVal = "B".repeat(2000);
        const mutatedQueryParams = request.queryParams.map((q) => ({ ...q, value: longParamVal }));
        cases.push({
            requestId: request.id,
            name: `${request.name} - Query Parameter Buffer Overflow (2KB)`,
            description: "Stress/Overflow: Sends 2KB string buffer values in all query parameters.",
            source: "generated",
            mutationType: "overflow_payload",
            mutationDescription: "Injected 2KB string buffer into query parameters.",
            queryParams: mutatedQueryParams,
            body: request.body,
            enabled,
            assertions: [
                {
                    id: crypto.randomUUID(),
                    type: "response_time_under",
                    maxMs
                }
            ]
        });
    }
    // 5. Path Params Overflow (Long string in path param)
    if (request.pathParams.length > 0) {
        const longPathVal = "P".repeat(500);
        const mutatedPathParams = request.pathParams.map((p) => ({ ...p, value: longPathVal }));
        cases.push({
            requestId: request.id,
            name: `${request.name} - Path Parameter Buffer Overflow (500B)`,
            description: "Stress/Overflow: Injects 500-byte long string buffer into path parameters to test URI length handling.",
            source: "generated",
            mutationType: "overflow_payload",
            mutationDescription: "Injected 500-byte string buffer into path parameters.",
            pathParams: mutatedPathParams,
            body: request.body,
            enabled,
            assertions: [
                {
                    id: crypto.randomUUID(),
                    type: "response_time_under",
                    maxMs
                }
            ]
        });
    }
    return cases;
}
/**
 * Builds test cases according to requested strategies (baseline, removed_fields, added_fields, overflow_payload).
 * When no strategies are specified, returns baseline tests (or generated example tests).
 */
export function generateTestCases(request, options) {
    const strategies = options?.strategies;
    // If no strategies specified, default to baseline
    if (!strategies || strategies.length === 0) {
        return generateBaselineTestCases(request);
    }
    const results = [];
    if (strategies.includes("baseline")) {
        results.push(...generateBaselineTestCases(request));
    }
    if (strategies.includes("removed_fields")) {
        results.push(...generateRemovedFieldTestCases(request));
    }
    if (strategies.includes("added_fields")) {
        results.push(...generateAddedFieldTestCases(request));
    }
    if (strategies.includes("smart_offline")) {
        results.push(...OfflineSmartTestGenerator.generate(request));
    }
    if (strategies.includes("overflow_payload")) {
        results.push(...generateOverflowTestCases(request));
    }
    return results;
}
//# sourceMappingURL=testGenerator.js.map