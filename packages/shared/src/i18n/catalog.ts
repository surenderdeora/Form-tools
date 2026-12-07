/** Message-catalog consistency checks (CI fails on missing keys or mismatched placeholders). */

export type Catalog = Readonly<Record<string, unknown>>;

/** A validated catalog: nested objects whose leaves are all strings. */
export interface MessageTree {
  readonly [key: string]: string | MessageTree;
}

export function isMessageTree(value: unknown): value is MessageTree {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  return Object.values(value).every((entry) => typeof entry === 'string' || isMessageTree(entry));
}

/** The message at a dotted key (`maintenance.title`), or undefined when it is not a string. */
export function messageAt(tree: MessageTree, key: string): string | undefined {
  let node: string | MessageTree | undefined = tree;
  for (const part of key.split('.')) {
    if (node === undefined || typeof node === 'string') return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

/** Flattens nested messages into `a.b.c` → string. Non-string leaves are reported as invalid. */
export function flattenCatalog(
  catalog: Catalog,
  prefix = '',
  into = new Map<string, string>(),
  invalid: string[] = [],
): { readonly messages: Map<string, string>; readonly invalid: string[] } {
  for (const [key, value] of Object.entries(catalog)) {
    const path = prefix === '' ? key : `${prefix}.${key}`;
    if (typeof value === 'string') {
      into.set(path, value);
    } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      flattenCatalog(value as Catalog, path, into, invalid);
    } else {
      invalid.push(path);
    }
  }
  return { messages: into, invalid };
}

/** Top-level ICU argument names in a message: `{count, plural, …}` and `{name}` → count, name. */
export function placeholderNames(message: string): string[] {
  const names = new Set<string>();
  let depth = 0;
  let start = -1;
  for (let index = 0; index < message.length; index += 1) {
    const char = message[index];
    if (char === "'" && message[index + 1] === '{') {
      const close = message.indexOf("'", index + 1);
      if (close > index) index = close;
      continue;
    }
    if (char === '{') {
      if (depth === 0) start = index + 1;
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        const name = message.slice(start, index).split(',')[0]?.trim();
        if (name !== undefined && /^[A-Za-z_][\w]*$/.test(name)) names.add(name);
        start = -1;
      }
    }
  }
  return [...names].sort();
}

export interface CatalogProblem {
  readonly locale: string;
  readonly key: string;
  readonly problem: 'missing' | 'extra' | 'placeholders' | 'invalid' | 'empty';
  readonly detail?: string;
}

/** Compares every locale catalog with the reference (default) locale. */
export function compareCatalogs(
  reference: { readonly locale: string; readonly catalog: Catalog },
  others: readonly { readonly locale: string; readonly catalog: Catalog }[],
): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const ref = flattenCatalog(reference.catalog);
  for (const key of ref.invalid)
    problems.push({ locale: reference.locale, key, problem: 'invalid' });
  for (const [key, value] of ref.messages) {
    if (value.trim() === '') problems.push({ locale: reference.locale, key, problem: 'empty' });
  }
  for (const other of others) {
    const flat = flattenCatalog(other.catalog);
    for (const key of flat.invalid)
      problems.push({ locale: other.locale, key, problem: 'invalid' });
    for (const [key, refValue] of ref.messages) {
      const value = flat.messages.get(key);
      if (value === undefined) {
        problems.push({ locale: other.locale, key, problem: 'missing' });
        continue;
      }
      if (value.trim() === '') problems.push({ locale: other.locale, key, problem: 'empty' });
      const expected = placeholderNames(refValue).join(',');
      const actual = placeholderNames(value).join(',');
      if (expected !== actual) {
        problems.push({
          locale: other.locale,
          key,
          problem: 'placeholders',
          detail: `expected {${expected}} but found {${actual}}`,
        });
      }
    }
    for (const key of flat.messages.keys()) {
      if (!ref.messages.has(key)) problems.push({ locale: other.locale, key, problem: 'extra' });
    }
  }
  return problems;
}
