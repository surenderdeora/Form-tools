import { describe, expect, it } from 'vitest';
import {
  findViolations,
  flattenReport,
  isLicenseAllowed,
  licenseReportSchema,
  renderInventory,
} from './licenses';

describe('isLicenseAllowed', () => {
  it('accepts permissive licenses and SPDX expressions made of them', () => {
    for (const license of ['MIT', 'Apache-2.0', 'ISC', 'BSD-3-Clause', 'BlueOak-1.0.0']) {
      expect(isLicenseAllowed(license)).toBe(true);
    }
    expect(isLicenseAllowed('(MIT OR GPL-3.0-only)')).toBe(true);
    expect(isLicenseAllowed('MIT AND ISC')).toBe(true);
    expect(isLicenseAllowed('Apache-2.0 WITH LLVM-exception')).toBe(true);
    expect(isLicenseAllowed('(MIT OR Apache-2.0) AND BSD-2-Clause')).toBe(true);
  });

  it('rejects copyleft, unknown and malformed expressions (fails closed)', () => {
    for (const license of [
      'GPL-3.0-only',
      'AGPL-3.0-or-later',
      'LGPL-3.0-or-later',
      'MPL-2.0',
      'MIT AND GPL-2.0-only',
      'Unknown',
      '',
      '(MIT',
      'MIT OR',
      'MIT WITH',
      'MIT )',
      'SEE LICENSE IN LICENSE.md',
      'Custom: https://example.com',
    ]) {
      expect(isLicenseAllowed(license), license).toBe(false);
    }
  });
});

describe('license report', () => {
  const report = licenseReportSchema.parse({
    MIT: [
      { name: 'zod', versions: ['4.6.7'], license: 'MIT', homepage: 'https://zod.dev' },
      { name: 'acorn', versions: ['8.19.0'], license: 'MIT' },
    ],
    'LGPL-3.0-or-later': [
      { name: '@img/sharp-libvips-linux-x64', versions: ['1.2.0'], license: 'LGPL-3.0-or-later' },
    ],
  });
  const production = flattenReport(report);

  it('flattens and sorts packages', () => {
    expect(production.map((pkg) => pkg.name)).toEqual([
      '@img/sharp-libvips-linux-x64',
      'acorn',
      'zod',
    ]);
  });

  it('flags non-permissive production packages unless a matching exception exists', () => {
    expect(findViolations(production, {}).map((pkg) => pkg.name)).toEqual([
      '@img/sharp-libvips-linux-x64',
    ]);
    const reviewed = {
      '@img/sharp-libvips-linux-x64': { license: 'LGPL-3.0-or-later', reason: 'libvips' },
    };
    expect(findViolations(production, reviewed)).toEqual([]);
    const outdatedReview = {
      '@img/sharp-libvips-linux-x64': { license: 'LGPL-2.1-only', reason: 'old review' },
    };
    expect(findViolations(production, outdatedReview)).toHaveLength(1);
  });

  it('renders a deterministic inventory listing dev-only packages separately', () => {
    const development = flattenReport({
      MIT: [
        { name: 'vitest', versions: ['5.1.2'], license: 'MIT' },
        { name: 'zod', versions: ['4.6.7'], license: 'MIT' },
      ],
    });
    const inventory = renderInventory(production, development, {
      '@img/sharp-libvips-linux-x64': { license: 'LGPL-3.0-or-later', reason: 'libvips' },
    });
    expect(inventory).toContain('## Production dependencies (3)');
    expect(inventory).toContain('## Development-only dependencies (1)');
    expect(inventory).toContain('| vitest | 5.1.2 | MIT |');
    expect(inventory).toContain('| @img/sharp-libvips-linux-x64 | LGPL-3.0-or-later | libvips |');
    expect(renderInventory(production, development)).toContain('None.');
    expect(renderInventory(production, development)).toBe(renderInventory(production, development));
  });
});
