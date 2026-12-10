import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { flattenCatalog } from './catalog';
import { readCatalog } from './files';
import { formatMessage, formatNumber, MessageSyntaxError, parseMessage } from './format';
import { LOCALE_META, LOCALES } from './index';

describe('formatMessage', () => {
  it('fills arguments and leaves a missing one visible', () => {
    expect(
      formatMessage('This file is {sizeMb} MB of {maxMb} MB.', { sizeMb: 31, maxMb: 30 }, 'en-IN'),
    ).toBe('This file is 31 MB of 30 MB.');
    expect(formatMessage('Use {accepted}.', {}, 'en-IN')).toBe('Use {accepted}.');
    expect(formatMessage('{ name }!', { name: 'A' }, 'en-IN')).toBe('A!');
  });

  it('keeps plain apostrophes and reads quoted braces', () => {
    expect(formatMessage("This file type isn't supported.", {}, 'en-IN')).toBe(
      "This file type isn't supported.",
    );
    expect(formatMessage("Type '{name}' or ''{name}''", { name: 'x' }, 'en-IN')).toBe(
      "Type {name} or 'x'",
    );
    expect(formatMessage("'{unclosed", {}, 'en-IN')).toBe('{unclosed');
    expect(formatMessage("a '}' b ''", {}, 'en-IN')).toBe("a } b '");
    expect(formatMessage("It's {n, plural, other {'#' is #}}", { n: 3 }, 'en-IN')).toBe(
      "It's # is 3",
    );
  });

  it('chooses plural forms by the locale’s rules, exact cases first', () => {
    const message = '{count, plural, =0 {No files} one {# file} other {# files}}';
    expect(formatMessage(message, { count: 0 }, 'en-IN')).toBe('No files');
    expect(formatMessage(message, { count: 1 }, 'en-IN')).toBe('1 file');
    expect(formatMessage(message, { count: 1200 }, 'en-IN')).toBe('1,200 files');
    expect(formatMessage(message, { count: 100000 }, 'en-IN')).toBe('1,00,000 files');
    // Hindi uses "one" for 0 and 1.
    const hindi = '{count, plural, one {# फ़ाइल} other {# फ़ाइलें}}';
    expect(formatMessage(hindi, { count: 1 }, 'hi-IN')).toBe('1 फ़ाइल');
    expect(formatMessage(hindi, { count: 3 }, 'hi-IN')).toBe('3 फ़ाइलें');
    expect(formatMessage('{n, plural, =1.5 {half more} other {#}}', { n: 1.5 }, 'en-IN')).toBe(
      'half more',
    );
  });

  it('selects by value and keeps # for the plural around a select', () => {
    const message =
      '{count, plural, one {{kind, select, pdf {# PDF} other {# image}}} other {{kind, select, pdf {# PDFs} other {# images}}}}';
    expect(formatMessage(message, { count: 1, kind: 'pdf' }, 'en-IN')).toBe('1 PDF');
    expect(formatMessage(message, { count: 2, kind: 'jpeg' }, 'en-IN')).toBe('2 images');
    expect(formatMessage('{kind, select, a {A} other {#}}', { kind: 'b' }, 'en-IN')).toBe('#');
  });

  it('treats text without braces as itself (property)', () => {
    fc.assert(
      fc.property(
        fc.string().filter((text) => !/[{}']/u.test(text)),
        (text) => formatMessage(text, {}, 'en-IN') === text,
      ),
    );
  });
});

describe('parseMessage', () => {
  it('refuses what the browser formatter does not support', () => {
    for (const message of [
      '{count, number}',
      '{date, date, short}',
      '{count, plural, offset:1 one {#} other {#}}',
      '{count, plural, one {#}}',
      '{count, plural, one {#} one {#} other {#}}',
      '{kind, select, =1 {a} other {b}}',
      '{unclosed',
      '{count, plural, one {#} other {#}',
      'stray }',
      '{}',
      '{name, plural other {x}}',
    ]) {
      expect(() => {
        parseMessage(message);
      }, message).toThrow(MessageSyntaxError);
    }
  });

  it('accepts every message of every catalog', () => {
    for (const locale of LOCALES) {
      const { messages } = flattenCatalog(readCatalog(locale));
      for (const [key, message] of messages) {
        expect(() => {
          parseMessage(message);
        }, `${locale}: ${key}`).not.toThrow();
      }
      expect(LOCALE_META[locale].intlLocale).toMatch(/^[a-z]{2}-[A-Z]{2}$/u);
    }
  });
});

describe('formatNumber', () => {
  it('groups digits as each site locale writes them, lakhs included', () => {
    expect(formatNumber(270_414, LOCALE_META.en.intlLocale)).toBe('2,70,414');
    expect(formatNumber(1_000_000, LOCALE_META.hi.intlLocale)).toBe('10,00,000');
    expect(formatNumber(20_000, 'en-IN')).toBe('20,000');
  });
});
