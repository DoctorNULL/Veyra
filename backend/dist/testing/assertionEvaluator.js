import { Ajv } from "ajv";
import { JSONPath } from "jsonpath-plus";
const ajv = new Ajv({ allErrors: true, strict: false });
function headerValue(result, headerName) {
    // axios already lowercases response header keys, so lookups are always
    // case-insensitive here; only the value comparison honors `caseSensitive`.
    return result.response?.headers[headerName.toLowerCase()];
}
function compareValues(actual, expected, caseSensitive) {
    return caseSensitive ? actual === expected : actual.toLowerCase() === expected.toLowerCase();
}
function jsonPathFirstMatch(body, path) {
    let parsed;
    try {
        parsed = JSON.parse(body);
    }
    catch {
        return { error: "Response body is not valid JSON" };
    }
    try {
        const matches = JSONPath({ path, json: parsed, wrap: true });
        if (matches.length === 0) {
            return { error: "No match found" };
        }
        return { value: matches[0] };
    }
    catch (error) {
        return { error: error instanceof Error ? error.message : "Invalid JSONPath expression" };
    }
}
/**
 * Judges one assertion against a dispatched request's result. Never throws:
 * a bad regex, an invalid JSONPath, a non-JSON body, or a malformed JSON
 * Schema document all become a failed outcome with a `message`, not a thrown
 * error — same convention as variables/extraction.ts#extract.
 */
export function evaluate(assertion, result) {
    const fail = (message, actual) => ({
        assertionId: assertion.id,
        type: assertion.type,
        passed: false,
        message,
        actual
    });
    const pass = (actual) => ({
        assertionId: assertion.id,
        type: assertion.type,
        passed: true,
        actual
    });
    try {
        if (!result.ok || !result.response) {
            return fail(result.error?.message ?? "No response received");
        }
        const { response } = result;
        switch (assertion.type) {
            case "status_code_equals": {
                if (response.statusCode === assertion.expectedStatusCode) {
                    return pass(String(response.statusCode));
                }
                return fail(`Expected status ${assertion.expectedStatusCode}, got ${response.statusCode}`, String(response.statusCode));
            }
            case "header_equals": {
                const actual = headerValue(result, assertion.headerName);
                if (actual === undefined) {
                    return fail(`Header "${assertion.headerName}" is not present`);
                }
                if (compareValues(actual, assertion.expectedValue, assertion.caseSensitive)) {
                    return pass(actual);
                }
                return fail(`Expected header "${assertion.headerName}" to equal "${assertion.expectedValue}", got "${actual}"`, actual);
            }
            case "header_contains": {
                const actual = headerValue(result, assertion.headerName);
                if (actual === undefined) {
                    return fail(`Header "${assertion.headerName}" is not present`);
                }
                const haystack = assertion.caseSensitive ? actual : actual.toLowerCase();
                const needle = assertion.caseSensitive ? assertion.expectedSubstring : assertion.expectedSubstring.toLowerCase();
                if (haystack.includes(needle)) {
                    return pass(actual);
                }
                return fail(`Expected header "${assertion.headerName}" to contain "${assertion.expectedSubstring}", got "${actual}"`, actual);
            }
            case "body_matches_regex": {
                let regex;
                try {
                    regex = new RegExp(assertion.pattern, assertion.flags);
                }
                catch (error) {
                    return fail(`Invalid regex: ${error instanceof Error ? error.message : String(error)}`);
                }
                if (regex.test(response.body)) {
                    return pass();
                }
                return fail(`Body did not match /${assertion.pattern}/${assertion.flags}`);
            }
            case "body_jsonpath_equals": {
                const outcome = jsonPathFirstMatch(response.body, assertion.jsonPath);
                if ("error" in outcome) {
                    return fail(outcome.error);
                }
                const actual = outcome.value === null || typeof outcome.value === "object" ? JSON.stringify(outcome.value) : String(outcome.value);
                if (actual === assertion.expectedValue) {
                    return pass(actual);
                }
                return fail(`Expected "${assertion.jsonPath}" to equal "${assertion.expectedValue}", got "${actual}"`, actual);
            }
            case "body_jsonpath_matches": {
                const outcome = jsonPathFirstMatch(response.body, assertion.jsonPath);
                if ("error" in outcome) {
                    return fail(outcome.error);
                }
                const actual = outcome.value === null || typeof outcome.value === "object" ? JSON.stringify(outcome.value) : String(outcome.value);
                let regex;
                try {
                    regex = new RegExp(assertion.pattern, assertion.flags);
                }
                catch (error) {
                    return fail(`Invalid regex: ${error instanceof Error ? error.message : String(error)}`);
                }
                if (regex.test(actual)) {
                    return pass(actual);
                }
                return fail(`Expected "${assertion.jsonPath}" (value "${actual}") to match /${assertion.pattern}/${assertion.flags}`, actual);
            }
            case "body_json_schema": {
                let parsed;
                try {
                    parsed = JSON.parse(response.body);
                }
                catch {
                    return fail("Response body is not valid JSON");
                }
                let validate;
                try {
                    validate = ajv.compile(assertion.schema);
                }
                catch (error) {
                    return fail(`Invalid JSON Schema: ${error instanceof Error ? error.message : String(error)}`);
                }
                if (validate(parsed)) {
                    return pass();
                }
                const detail = ajv.errorsText(validate.errors, { separator: "; " });
                return fail(`Body does not match schema: ${detail}`);
            }
            case "response_time_under": {
                const timingMs = result.timingMs;
                if (timingMs === undefined) {
                    return fail("No timing information available");
                }
                if (timingMs <= assertion.maxMs) {
                    return pass(`${timingMs}ms`);
                }
                return fail(`Expected response under ${assertion.maxMs}ms, took ${timingMs}ms`, `${timingMs}ms`);
            }
            default: {
                const exhaustive = assertion;
                return fail(`Unknown assertion type: ${JSON.stringify(exhaustive)}`);
            }
        }
    }
    catch (error) {
        return fail(error instanceof Error ? error.message : "Assertion evaluation failed");
    }
}
//# sourceMappingURL=assertionEvaluator.js.map