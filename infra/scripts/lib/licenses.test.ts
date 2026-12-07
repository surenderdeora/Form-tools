import { describe, expect, it } from 'vitest';
import {
  comparableInventory,
  exceptionFor,
  findViolations,
  flattenReport,
  isLicenseAllowed,
  LICENSE_EXCEPTIONS,
  licenseReportSchema,
  PLATFORM_SECTION_HEADING,
  renderInventory,
  type LicenseException,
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

describe('reviewed exceptions', () => {
  const libvips: readonly LicenseException[] = [
    { packages: '@img/sharp-*', licenses: ['LGPL-3.0-or-later'], reason: 'libvips' },
    { packages: 'caniuse-lite', licenses: ['CC-BY-4.0'], reason: 'data' },
  ];

  it('match a package family by prefix and an exact package by name', () => {
    expect(
      exceptionFor(
        { name: '@img/sharp-libvips-linux-arm64', license: 'LGPL-3.0-or-later' },
        libvips,
      ),
    ).toBe(libvips[0]);
    expect(exceptionFor({ name: 'caniuse-lite', license: 'CC-BY-4.0' }, libvips)).toBe(libvips[1]);
    expect(
      exceptionFor({ name: 'caniuse-lite-fork', license: 'CC-BY-4.0' }, libvips),
    ).toBeUndefined();
  });

  it('cover only the exact license strings that were reviewed', () => {
    expect(
      exceptionFor({ name: '@img/sharp-libvips-linux-x64', license: 'GPL-3.0-only' }, libvips),
    ).toBeUndefined();
  });

  it('cover the sharp binaries of every platform the project builds on', () => {
    for (const pkg of [
      { name: '@img/sharp-libvips-linux-x64', license: 'LGPL-3.0-or-later' },
      { name: '@img/sharp-libvips-linuxmusl-arm64', license: 'LGPL-3.0-or-later' },
      { name: '@img/sharp-win32-x64', license: 'Apache-2.0 AND LGPL-3.0-or-later' },
    ]) {
      expect(exceptionFor(pkg, LICENSE_EXCEPTIONS), pkg.name).toBeDefined();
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
      {
        name: '@img/sharp-libvips-linux-x64',
        versions: ['1.2.0'],
        license: 'LGPL-3.0-or-later',
        paths: ['/repo/node_modules/.pnpm/@img+sharp-libvips-linux-x64@1.2.0'],
      },
    ],
  });
  const production = flattenReport(report, (paths) => paths.some((path) => path.includes('@img+')));
  const exceptions: readonly LicenseException[] = [
    { packages: '@img/sharp-*', licenses: ['LGPL-3.0-or-later'], reason: 'libvips' },
  ];

  it('flattens and sorts packages and marks platform binaries', () => {
    expect(production.map((pkg) => pkg.name)).toEqual([
      '@img/sharp-libvips-linux-x64',
      'acorn',
      'zod',
    ]);
    expect(production.map((pkg) => pkg.platformSpecific)).toEqual([true, false, false]);
    expect(flattenReport(report).every((pkg) => !pkg.platformSpecific)).toBe(true);
  });

  it('flags non-permissive production packages unless a matching exception exists', () => {
    expect(findViolations(production, []).map((pkg) => pkg.name)).toEqual([
      '@img/sharp-libvips-linux-x64',
    ]);
    expect(findViolations(production, exceptions)).toEqual([]);
    const outdatedReview: readonly LicenseException[] = [
      { packages: '@img/sharp-*', licenses: ['LGPL-2.1-only'], reason: 'old review' },
    ];
    expect(findViolations(production, outdatedReview)).toHaveLength(1);
  });

  it('renders a deterministic inventory with platform binaries in their own section', () => {
    const development = flattenReport({
      MIT: [
        { name: 'vitest', versions: ['5.1.2'], license: 'MIT' },
        { name: 'zod', versions: ['4.6.7'], license: 'MIT' },
      ],
    });
    const inventory = renderInventory(production, development, exceptions);
    expect(inventory).toContain('## Production dependencies (2)');
    expect(inventory).toContain('## Development-only dependencies (1)');
    expect(inventory).toContain('| vitest | 5.1.2 | MIT |');
    expect(inventory).toContain('| @img/sharp-* | LGPL-3.0-or-later | libvips |');
    expect(inventory).toContain(
      '| @img/sharp-libvips-linux-x64 | 1.2.0 | LGPL-3.0-or-later | production |',
    );
    expect(inventory.indexOf(PLATFORM_SECTION_HEADING)).toBeGreaterThan(
      inventory.indexOf('## Development-only dependencies'),
    );
    expect(renderInventory(production, development, [])).toContain('None.');
    expect(renderInventory(production, development)).toBe(renderInventory(production, development));
  });

  it('compares inventories without the platform section or line-ending differences', () => {
    const linux = renderInventory(production, [], exceptions);
    const windows = renderInventory(
      flattenReport(report, () => false).filter((pkg) => !pkg.name.startsWith('@img/')),
      [],
      exceptions,
    ).replaceAll('\n', '\r\n');
    expect(comparableInventory(windows)).toBe(comparableInventory(linux));
    expect(comparableInventory(linux)).not.toContain(PLATFORM_SECTION_HEADING);
    expect(comparableInventory('no platform section')).toBe('no platform section');
  });
});
