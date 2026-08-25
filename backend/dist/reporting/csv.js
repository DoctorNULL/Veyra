/** Shared by every reporting CSV builder — quotes a field only when it needs it. */
export function csvEscape(value) {
    if (value === null || value === undefined) {
        return "";
    }
    const text = String(value);
    const escaped = text.replace(/"/g, '""');
    return /[",\n]/.test(text) ? `"${escaped}"` : escaped;
}
export function csvRow(fields) {
    return fields.map(csvEscape).join(",");
}
//# sourceMappingURL=csv.js.map