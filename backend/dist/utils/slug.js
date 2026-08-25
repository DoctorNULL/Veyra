import path from "node:path";
import { ConflictError, ValidationError } from "./errors.js";
/**
 * Project slugs double as directory names, so they are the boundary between
 * user-supplied text and the filesystem (spec Section 50). Everything here is
 * deliberately strict: generate conservatively, validate on every read.
 */
/** A slug may only ever be lowercase alphanumerics separated by single hyphens. */
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 64;
/**
 * Names Windows refuses to use for a directory, regardless of extension.
 * Checked case-insensitively against the generated slug.
 */
const RESERVED_NAMES = new Set([
    "con", "prn", "aux", "nul",
    "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9",
    "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9"
]);
const FALLBACK_SLUG = "project";
/**
 * Reduce arbitrary text to a safe slug. Characters outside [a-z0-9] become
 * separators, so path separators, traversal sequences, drive letters, NUL
 * bytes and unicode tricks cannot survive this transformation.
 */
export function slugify(input) {
    const slug = input
        .normalize("NFKD")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, MAX_SLUG_LENGTH)
        .replace(/-+$/g, "");
    if (slug.length === 0) {
        return FALLBACK_SLUG;
    }
    if (RESERVED_NAMES.has(slug)) {
        return `${slug}-project`;
    }
    return slug;
}
/** True only for strings that are safe to use as a directory name. */
export function isValidSlug(value) {
    return (value.length > 0 &&
        value.length <= MAX_SLUG_LENGTH &&
        SLUG_PATTERN.test(value) &&
        !RESERVED_NAMES.has(value));
}
/**
 * Resolve a slug to an absolute directory inside `baseDir`, refusing anything
 * that is not a direct, validly-named child. Both the pattern check and the
 * resolved-prefix check are applied: the first rejects malformed input, the
 * second is a defence-in-depth assertion that resolution stayed in bounds.
 */
export function resolveChildDir(baseDir, slug) {
    if (!isValidSlug(slug)) {
        throw new ValidationError(`Invalid project identifier: ${JSON.stringify(slug)}`);
    }
    const base = path.resolve(baseDir);
    const resolved = path.resolve(base, slug);
    if (path.dirname(resolved) !== base) {
        throw new ValidationError(`Invalid project identifier: ${JSON.stringify(slug)}`);
    }
    return resolved;
}
/**
 * Pick the first free slug in the `desired`, `desired-2`, `desired-3`… series.
 * `taken` is the set of slugs already in use.
 */
export function uniqueSlug(desired, taken) {
    if (!taken.has(desired)) {
        return desired;
    }
    for (let suffix = 2; suffix < 10_000; suffix += 1) {
        const tail = `-${suffix}`;
        const trimmed = desired.slice(0, MAX_SLUG_LENGTH - tail.length).replace(/-+$/g, "");
        const candidate = `${trimmed}${tail}`;
        if (!taken.has(candidate)) {
            return candidate;
        }
    }
    throw new ConflictError("Could not allocate a unique project identifier");
}
//# sourceMappingURL=slug.js.map