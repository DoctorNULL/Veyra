/**
 * Secret redaction for exports and logs (spec Sections 50 and 53).
 *
 * This walks values generically by key name rather than by known field paths,
 * so it keeps protecting tokens, passwords and API keys as later phases add
 * authentication, cookie and variable structures to the project container.
 */
const SENSITIVE_KEY_PATTERN = /(pass(word|phrase)?|secret|token|api[-_]?key|authorization|auth[-_]?header|credential|private[-_]?key|client[-_]?secret|session[-_]?id|cookie)/i;
/**
 * Keys that are structural metadata rather than credentials. Once inside a
 * sensitive subtree everything is redacted by default, so without this an
 * exported token would lose the labels needed to reconstruct its config —
 * `tokens: [{ name, accessToken }]` would redact `name` along with the value.
 *
 * Only keys that are metadata by nature belong here; anything unrecognised
 * stays redacted, so a field a later phase adds errs on the safe side.
 */
const STRUCTURAL_KEYS = new Set([
    "id",
    "name",
    "label",
    "type",
    "kind",
    "location",
    "format",
    "source",
    "enabled",
    "required",
    "description",
    "expiresin",
    "expiresat",
    // Phase 5: a cookie's domain/path identify which site it belongs to —
    // structural like `name`, not a credential like its `value`.
    "domain",
    "path"
]);
export const REDACTED = "***REDACTED***";
/** True when a key name suggests its value is a credential. */
export function isSensitiveKey(key) {
    return SENSITIVE_KEY_PATTERN.test(key);
}
/** True when a key holds structural metadata that is never itself a secret. */
export function isStructuralKey(key) {
    return STRUCTURAL_KEYS.has(key.toLowerCase());
}
/**
 * Deep-copy `value`, replacing credentials with a placeholder. Structure is
 * preserved so an export still round-trips — the importer sees the shape, and
 * the labels identifying each entry, just not the secrets.
 */
export function redactSecrets(value) {
    return redactNode(value, false);
}
function redactNode(value, inSensitiveSubtree) {
    if (Array.isArray(value)) {
        // Arrays carry inherited sensitivity through to their elements, so a bare
        // list of secrets (`tokens: ["abc", "def"]`) is redacted too.
        return value.map((item) => redactNode(item, inSensitiveSubtree));
    }
    if (value !== null && typeof value === "object") {
        const output = {};
        for (const [key, nested] of Object.entries(value)) {
            const sensitive = isStructuralKey(key)
                ? false
                : inSensitiveSubtree || isSensitiveKey(key);
            output[key] = redactNode(nested, sensitive);
        }
        return output;
    }
    // Only leaves are replaced; empty and absent values are left recognisable.
    if (inSensitiveSubtree && value !== null && value !== undefined && value !== "") {
        return REDACTED;
    }
    return value;
}
/**
 * Mask a credential for display, keeping just enough to correlate it with a
 * value seen elsewhere (spec Section 50: `Bearer eyJhbGci...****...8F2`).
 */
export function maskSecret(value) {
    if (value.length <= 12) {
        return "****";
    }
    return `${value.slice(0, 8)}...****...${value.slice(-3)}`;
}
//# sourceMappingURL=redactSecrets.js.map