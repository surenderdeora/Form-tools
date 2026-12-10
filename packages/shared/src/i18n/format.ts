/**
 * Message formatting for the browser without next-intl's runtime (ADR-0064). It supports the
 * part of ICU MessageFormat the catalogs use: `{name}` arguments, `{name, plural, …}` with
 * `=n` cases and `#`, `{name, select, …}`, and apostrophe quoting (`'{'` is a literal brace,
 * `''` an apostrophe, and any other apostrophe is text, as in "isn't"). Values shown as
 * arguments are formatted by the caller; `#` uses the locale's number format.
 */

export type MessageValue = string | number;
export type MessageValues = Readonly<Record<string, MessageValue>>;

type MessageNode =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'argument'; readonly name: string }
  | { readonly kind: 'pound' }
  | {
      readonly kind: 'plural' | 'select';
      readonly name: string;
      readonly cases: ReadonlyMap<string, readonly MessageNode[]>;
    };

export class MessageSyntaxError extends Error {
  override readonly name = 'MessageSyntaxError';
}

const IDENTIFIER = /^[\p{L}\p{N}_-]+/u;
const CASE_KEY = /^(?:=-?\d+(?:\.\d+)?|[\p{L}_][\p{L}\p{N}_-]*)/u;

class Parser {
  #index = 0;

  constructor(private readonly source: string) {}

  parse(): MessageNode[] {
    const nodes = this.#nodes(false, false);
    if (this.#index < this.source.length) this.#fail('unexpected "}"');
    return nodes;
  }

  /** Text and arguments up to the end of the message, or up to the `}` closing a case. */
  #nodes(inPlural: boolean, inCase: boolean): MessageNode[] {
    const nodes: MessageNode[] = [];
    let text = '';
    const flush = (): void => {
      if (text !== '') nodes.push({ kind: 'text', text });
      text = '';
    };
    while (this.#index < this.source.length) {
      const char = this.source.charAt(this.#index);
      if (char === "'") {
        text += this.#apostrophe(inPlural);
      } else if (char === '{') {
        flush();
        nodes.push(this.#argument(inPlural));
      } else if (char === '}') {
        if (!inCase) this.#fail('unexpected "}"');
        break;
      } else if (char === '#' && inPlural) {
        flush();
        nodes.push({ kind: 'pound' });
        this.#index += 1;
      } else {
        text += char;
        this.#index += 1;
      }
    }
    flush();
    return nodes;
  }

  /** An apostrophe: an escaped one, the start of quoted text, or a plain character. */
  #apostrophe(inPlural: boolean): string {
    const next = this.source.charAt(this.#index + 1);
    if (next === "'") {
      this.#index += 2;
      return "'";
    }
    if (next !== '{' && next !== '}' && !(inPlural && next === '#')) {
      this.#index += 1;
      return "'";
    }
    this.#index += 1;
    let quoted = '';
    while (this.#index < this.source.length) {
      const char = this.source.charAt(this.#index);
      if (char === "'") {
        if (this.source.charAt(this.#index + 1) === "'") {
          quoted += "'";
          this.#index += 2;
          continue;
        }
        this.#index += 1;
        return quoted;
      }
      quoted += char;
      this.#index += 1;
    }
    return quoted;
  }

  #argument(inPlural: boolean): MessageNode {
    this.#index += 1;
    this.#spaces();
    const name = this.#match(IDENTIFIER, 'an argument name');
    this.#spaces();
    if (this.#take('}')) return { kind: 'argument', name };
    this.#expect(',');
    this.#spaces();
    const type = this.#match(IDENTIFIER, 'an argument type');
    if (type !== 'plural' && type !== 'select') this.#fail(`unsupported argument type "${type}"`);
    this.#spaces();
    this.#expect(',');
    const cases = new Map<string, readonly MessageNode[]>();
    for (;;) {
      this.#spaces();
      if (this.#take('}')) break;
      const key = this.#match(CASE_KEY, 'a case name');
      if (key.startsWith('=') && type !== 'plural') this.#fail(`"${key}" outside a plural`);
      if (cases.has(key)) this.#fail(`case "${key}" appears twice`);
      this.#spaces();
      this.#expect('{');
      cases.set(key, this.#nodes(inPlural || type === 'plural', true));
      this.#expect('}');
    }
    if (!cases.has('other')) this.#fail(`"${name}" has no "other" case`);
    return { kind: type, name, cases };
  }

  #spaces(): void {
    while (/\s/u.test(this.source.charAt(this.#index))) this.#index += 1;
  }

  #take(char: string): boolean {
    if (this.source.charAt(this.#index) !== char) return false;
    this.#index += 1;
    return true;
  }

  #expect(char: string): void {
    if (!this.#take(char)) this.#fail(`expected "${char}"`);
  }

  #match(pattern: RegExp, what: string): string {
    const found = pattern.exec(this.source.slice(this.#index));
    if (found === null) this.#fail(`expected ${what}`);
    this.#index += found[0].length;
    return found[0];
  }

  #fail(problem: string): never {
    throw new MessageSyntaxError(`${problem} at ${String(this.#index)} in "${this.source}"`);
  }
}

const parsed = new Map<string, readonly MessageNode[]>();

/** Checks a message; throws MessageSyntaxError where it uses more than the supported subset. */
export function parseMessage(message: string): void {
  nodesOf(message);
}

function nodesOf(message: string): readonly MessageNode[] {
  let nodes = parsed.get(message);
  if (nodes === undefined) {
    nodes = new Parser(message).parse();
    parsed.set(message, nodes);
  }
  return nodes;
}

const pluralRules = new Map<string, Intl.PluralRules>();
const numberFormats = new Map<string, Intl.NumberFormat>();

function pluralCategory(value: number, locale: string): string {
  let rules = pluralRules.get(locale);
  if (rules === undefined) {
    rules = new Intl.PluralRules(locale);
    pluralRules.set(locale, rules);
  }
  return rules.select(value);
}

/**
 * A number as people in `locale` (a BCP 47 tag such as `en-IN`) write it, such as "2,00,000":
 * the one way pages and tools group digits, so a page's copy and its tool always agree.
 */
export function formatNumber(value: number, locale: string): string {
  let format = numberFormats.get(locale);
  if (format === undefined) {
    format = new Intl.NumberFormat(locale);
    numberFormats.set(locale, format);
  }
  return format.format(value);
}

function render(
  nodes: readonly MessageNode[],
  values: MessageValues,
  locale: string,
  pound: string | null,
): string {
  let output = '';
  for (const node of nodes) {
    if (node.kind === 'text') {
      output += node.text;
    } else if (node.kind === 'pound') {
      output += pound ?? '#';
    } else if (node.kind === 'argument') {
      const value = values[node.name];
      // A missing value stays visible, so tests and reviewers notice it.
      output += value === undefined ? `{${node.name}}` : String(value);
    } else if (node.kind === 'plural') {
      const count = Number(values[node.name]);
      const body =
        node.cases.get(`=${String(count)}`) ??
        node.cases.get(pluralCategory(count, locale)) ??
        node.cases.get('other') ??
        [];
      output += render(body, values, locale, formatNumber(count, locale));
    } else {
      const choice = String(values[node.name]);
      const body = node.cases.get(choice) ?? node.cases.get('other') ?? [];
      output += render(body, values, locale, pound);
    }
  }
  return output;
}

/** Fills a catalog message with values for `locale` (a BCP 47 tag such as `hi-IN`). */
export function formatMessage(message: string, values: MessageValues, locale: string): string {
  return render(nodesOf(message), values, locale, null);
}
