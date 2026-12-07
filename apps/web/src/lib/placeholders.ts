/**
 * Client components receive some translated messages with `{name}` placeholders still in them,
 * because the value only exists in the browser (the search query, an error reference). A
 * replacer function keeps `$` sequences in user input literal, unlike a replacement string.
 */
export function fillPlaceholders(
  template: string,
  values: Readonly<Record<string, string>>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}

/** The digest Next.js attaches to server errors (it matches the server log entry), if any. */
export function errorDigest(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('digest' in error)) return null;
  const { digest } = error;
  return typeof digest === 'string' && digest !== '' ? digest : null;
}
