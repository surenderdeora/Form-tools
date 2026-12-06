/** Minimal, strict `.env` reader/writer shared by setup and the `.env.example` checks. */

export interface EnvEntry {
  readonly key: string;
  readonly value: string;
  /** Optional comment lines written above the entry. */
  readonly comment?: readonly string[];
}

const KEY_PATTERN = /^[A-Z][A-Z0-9_]*$/;
/** Plain values: nothing any .env dialect (Docker Compose, Node --env-file, dotenv) treats specially. */
const PLAIN_VALUE = /^[^\s"'#`$\\]*$/;
/**
 * Values with spaces (e.g. paths) are double-quoted. `$`, backslashes and backticks are refused
 * because dialects disagree on interpolating or escaping them.
 */
const QUOTABLE_VALUE = /^[^\r\n"`$\\]*$/;

export class EnvFileError extends Error {
  override readonly name = 'EnvFileError';
}

function renderValue(key: string, value: string): string {
  if (PLAIN_VALUE.test(value)) return value;
  if (QUOTABLE_VALUE.test(value)) return `"${value}"`;
  throw new EnvFileError(`value of ${key} contains characters that cannot be written safely`);
}

export function serializeEnv(entries: readonly EnvEntry[], header: readonly string[] = []): string {
  const lines = header.map((line) => `# ${line}`.trimEnd());
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!KEY_PATTERN.test(entry.key)) throw new EnvFileError(`invalid variable name: ${entry.key}`);
    if (seen.has(entry.key)) throw new EnvFileError(`duplicate variable: ${entry.key}`);
    const value = renderValue(entry.key, entry.value);
    seen.add(entry.key);
    if (entry.comment && entry.comment.length > 0) {
      if (lines.length > 0) lines.push('');
      for (const comment of entry.comment) lines.push(`# ${comment}`.trimEnd());
    }
    lines.push(`${entry.key}=${value}`);
  }
  return `${lines.join('\n')}\n`;
}

function unquote(value: string): string {
  const first = value.charAt(0);
  if (value.length >= 2 && (first === '"' || first === "'") && value.endsWith(first)) {
    return value.slice(1, -1);
  }
  return value;
}

/** Parses `KEY=value` lines; comments and blank lines are ignored, duplicates are errors. */
export function parseEnvFile(text: string): Map<string, string> {
  const values = new Map<string, string>();
  for (const [index, rawLine] of text.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    const key = separator > 0 ? line.slice(0, separator) : '';
    if (!KEY_PATTERN.test(key)) {
      throw new EnvFileError(`line ${String(index + 1)}: expected KEY=value`);
    }
    if (values.has(key)) throw new EnvFileError(`line ${String(index + 1)}: duplicate ${key}`);
    values.set(key, unquote(line.slice(separator + 1)));
  }
  return values;
}
