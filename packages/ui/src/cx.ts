/** Joins class names, skipping empty and falsy values (no runtime dependency needed). */
export type ClassValue = string | false | null | undefined | 0;

export function cx(...values: readonly ClassValue[]): string {
  return values
    .filter((value): value is string => typeof value === 'string' && value !== '')
    .join(' ');
}
