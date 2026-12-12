/** Deduplicates diagnostics by severity, line, column, and message. */
export function dedupeDiagnostics<T extends { severity: string; line: number | null; column: number | null; message: string }>(
  diagnostics: T[],
): T[] {
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const diagnostic of diagnostics) {
    const key = `${diagnostic.severity}:${diagnostic.line}:${diagnostic.column}:${diagnostic.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(diagnostic);
  }
  return unique;
}