import { JSONPath } from "jsonpath-plus";
/**
 * Applies configured JSONPath rules to a response body (spec Section 17).
 * Never throws: a non-JSON body, a path that matches nothing, or a match
 * that isn't a primitive all become a per-rule `error`, not a failed
 * request — extraction is a best-effort side effect of a Send, not part of
 * whether that Send itself succeeded.
 */
export function extract(responseBody, rules) {
    if (rules.length === 0) {
        return [];
    }
    let parsed;
    try {
        parsed = JSON.parse(responseBody);
    }
    catch {
        return rules.map((rule) => ({
            variableName: rule.variableName,
            jsonPath: rule.jsonPath,
            error: "Response body is not valid JSON"
        }));
    }
    return rules.map((rule) => {
        let matches;
        try {
            matches = JSONPath({ path: rule.jsonPath, json: parsed, wrap: true });
        }
        catch (error) {
            return {
                variableName: rule.variableName,
                jsonPath: rule.jsonPath,
                error: error instanceof Error ? error.message : "Invalid JSONPath expression"
            };
        }
        if (matches.length === 0) {
            return { variableName: rule.variableName, jsonPath: rule.jsonPath, error: "No match found" };
        }
        const [value] = matches;
        if (value === null || typeof value === "object") {
            return {
                variableName: rule.variableName,
                jsonPath: rule.jsonPath,
                error: "Matched value is not a simple value (string, number, or boolean)"
            };
        }
        return { variableName: rule.variableName, jsonPath: rule.jsonPath, value: String(value) };
    });
}
//# sourceMappingURL=extraction.js.map