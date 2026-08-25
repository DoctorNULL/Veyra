type CsvField = string | number | boolean | null | undefined;

/** Shared by every reporting CSV builder — quotes a field only when it needs it. */
export function csvEscape(value: CsvField): string {
  if (value === null || value === undefined) {
    return "";
  }
  const text = String(value);
  const escaped = text.replace(/"/g, '""');
  return /[",\n]/.test(text) ? `"${escaped}"` : escaped;
}

export function csvRow(fields: CsvField[]): string {
  return fields.map(csvEscape).join(",");
}
