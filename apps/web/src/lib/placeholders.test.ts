import { describe, expect, it } from 'vitest';
import { errorDigest, fillPlaceholders } from './placeholders';

describe('fillPlaceholders', () => {
  it('fills every known placeholder and leaves unknown ones in place', () => {
    expect(fillPlaceholders('Results for “{query}”', { query: 'photo 20kb' })).toBe(
      'Results for “photo 20kb”',
    );
    expect(fillPlaceholders('{a} and {a}, {b}', { a: 'x' })).toBe('x and x, {b}');
  });

  it('keeps $ sequences from user input literal', () => {
    expect(fillPlaceholders('No tools match “{query}”.', { query: "$& $1 $' $$" })).toBe(
      "No tools match “$& $1 $' $$”.",
    );
  });
});

describe('errorDigest', () => {
  it('reads the digest of server errors only', () => {
    expect(errorDigest(Object.assign(new Error('x'), { digest: '2486318431' }))).toBe('2486318431');
    expect(errorDigest(new Error('x'))).toBeNull();
    expect(errorDigest(Object.assign(new Error('x'), { digest: '' }))).toBeNull();
    expect(errorDigest({ digest: 42 })).toBeNull();
    expect(errorDigest('thrown string')).toBeNull();
    expect(errorDigest(null)).toBeNull();
  });
});
