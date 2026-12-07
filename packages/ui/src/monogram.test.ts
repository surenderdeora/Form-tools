import { describe, expect, it } from 'vitest';
import { cx } from './cx';
import { monogramOf } from './monogram';

describe('monogram', () => {
  it('takes the first character of the first two words', () => {
    expect(monogramOf('Site Name')).toBe('SN');
    expect(monogramOf('formready')).toBe('F');
    expect(monogramOf('  pixel   perfect  tools ')).toBe('PP');
    expect(monogramOf('photo-size.in')).toBe('PS');
    expect(monogramOf('(Quick) Forms')).toBe('QF');
  });

  it('keeps Devanagari vowel signs with their consonant', () => {
    expect(monogramOf('फॉर्म टूल्स')).toBe('फॉटू');
  });

  it('falls back to a question mark without letters', () => {
    expect(monogramOf('')).toBe('?');
    expect(monogramOf(' -- ')).toBe('?');
  });
});

describe('cx', () => {
  it('joins truthy class names', () => {
    expect(cx('a', false, null, undefined, 0, '', 'b')).toBe('a b');
    expect(cx()).toBe('');
  });
});
