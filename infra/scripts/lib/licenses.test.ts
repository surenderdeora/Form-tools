import { describe, expect, it } from 'vitest';
import {
  BUNDLES,
  bundleDrift,
  comparableInventory,
  compiledPackageFrom,
  exceptionFor,
  findCompiledViolations,
  findViolations,
  flattenReport,
  installPaths,
  isLicenseAllowed,
  LICENSE_EXCEPTIONS,
  licenseReportSchema,
  modulesMarkedIn,
  PLATFORM_SECTION_HEADING,
  renderInventory,
  type Bundle,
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
    expect(isLicenseAllowed('(MIT AND Zlib)')).toBe(true);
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

describe('compiled packages', () => {
  it('finds the install folders of a package in the report', () => {
    const report = licenseReportSchema.parse({
      MIT: [
        { name: 'next', versions: ['16.5.0'], license: 'MIT', paths: ['/repo/next-a'] },
        { name: 'zod', versions: ['4.6.7'], license: 'MIT', paths: ['/repo/zod'] },
      ],
      ISC: [{ name: 'next', versions: ['16.4.0'], license: 'ISC' }],
    });
    expect(installPaths(report, 'next')).toEqual(['/repo/next-a']);
    expect(installPaths(report, 'react')).toEqual([]);
  });

  it('reads name, version and a declared license from a compiled manifest', () => {
    expect(
      compiledPackageFrom(
        { name: 'zod', version: '4.1.0', license: 'MIT' },
        'next/dist/compiled/zod',
      ),
    ).toEqual({
      name: 'zod',
      version: '4.1.0',
      license: 'MIT',
      location: 'next/dist/compiled/zod',
    });
    expect(compiledPackageFrom({ name: 'react-builtin', license: { type: 'MIT' } }, 'x')).toEqual({
      name: 'react-builtin',
      version: null,
      license: null,
      location: 'x',
    });
    expect(compiledPackageFrom({ type: 'module' }, 'x')).toBeNull();
    expect(compiledPackageFrom('not a manifest', 'x')).toBeNull();
  });

  it('reads the modules esbuild marks in a bundle', () => {
    const source = [
      '// node_modules/.pnpm/satori@0.29.0/node_modules/satori/dist/index.js',
      'var a = 1;',
      '  // node_modules/.pnpm/@shuding+opentype.js@1.4.0-beta.0/node_modules/@shuding/opentype.js/dist/x.js',
      '// node_modules/.pnpm/string_decoder@1.3.0/node_modules/string_decoder/lib/index.js',
      '// node_modules/.pnpm/use-sync@1.0.0_react@19.2.0/node_modules/use-sync/index.js',
      '// node_modules/.pnpm/satori@0.29.0/node_modules/satori/dist/index.js',
      'const path = "node_modules/.pnpm/hidden@1.0.0/node_modules/hidden/index.js";',
      '// src/index.ts',
    ].join('\n');
    expect(modulesMarkedIn(source)).toEqual([
      '@shuding/opentype.js@1.4.0-beta.0',
      'satori@0.29.0',
      'string_decoder@1.3.0',
      'use-sync@1.0.0',
    ]);
  });

  const bundle: Bundle = {
    package: 'next',
    folder: 'dist/compiled/og',
    purpose: 'Images.',
    components: [
      { name: 'satori', version: '0.29.0', license: 'MPL-2.0', code: true, files: [] },
      { name: 'resvg', version: '2.4.1', license: 'MPL-2.0', code: true, files: ['resvg.wasm'] },
      { name: 'Geist', version: '1.800', license: 'OFL-1.1', code: false, files: ['font.ttf'] },
    ],
  };

  it('report every difference between a reviewed bundle and the installed one', () => {
    expect(
      bundleDrift(bundle, {
        modules: ['resvg@2.4.1', 'satori@0.29.0'],
        files: ['font.ttf', 'resvg.wasm'],
      }),
    ).toEqual([]);
    expect(
      bundleDrift(bundle, {
        modules: ['left-pad@1.3.0', 'resvg@2.4.1', 'satori@0.30.0'],
        files: ['extra.wasm', 'resvg.wasm'],
      }),
    ).toEqual([
      'next/dist/compiled/og bundles left-pad@1.3.0, which is not reviewed',
      'next/dist/compiled/og bundles satori@0.30.0, which is not reviewed',
      'next/dist/compiled/og no longer bundles satori@0.29.0',
      'next/dist/compiled/og no longer ships font.ttf',
      'next/dist/compiled/og ships extra.wasm, which is not reviewed',
    ]);
  });

  it('match data files by their ending, only in the folder itself', () => {
    const data: Bundle = {
      package: 'pdfjs-dist',
      folder: 'cmaps',
      purpose: 'Maps.',
      components: [
        { name: 'maps', version: null, license: 'BSD-3-Clause', code: false, files: ['*.bcmap'] },
      ],
    };
    expect(bundleDrift(data, { modules: [], files: ['a.bcmap', 'b.bcmap'] })).toEqual([]);
    expect(
      bundleDrift(data, { modules: [], files: ['a.bcmap', 'extra/c.bcmap', 'notes.txt'] }),
    ).toEqual([
      'pdfjs-dist/cmaps ships extra/c.bcmap, which is not reviewed',
      'pdfjs-dist/cmaps ships notes.txt, which is not reviewed',
    ]);
    expect(bundleDrift(data, { modules: [], files: [] })).toEqual([
      'pdfjs-dist/cmaps no longer ships *.bcmap',
    ]);
  });

  it('flag declared licenses outside the policy unless reviewed', () => {
    const compiled = [
      { name: 'zod', version: '4.1.0', license: 'MIT', location: 'next/dist/compiled/zod' },
      { name: 'react-builtin', version: null, license: null, location: 'next/dist/compiled/react' },
      {
        name: 'copyleft',
        version: null,
        license: 'GPL-3.0-only',
        location: 'next/dist/compiled/c',
      },
    ];
    const reviewed: readonly LicenseException[] = [
      { packages: 'satori', licenses: ['MPL-2.0'], reason: 'r' },
      { packages: 'resvg', licenses: ['MPL-2.0'], reason: 'r' },
      { packages: 'Geist', licenses: ['OFL-1.1'], reason: 'r' },
    ];
    expect(findCompiledViolations(compiled, [bundle], reviewed)).toEqual([
      'copyleft@? (next/dist/compiled/c): GPL-3.0-only',
    ]);
    expect(findCompiledViolations([], [bundle], reviewed.slice(1))).toEqual([
      'satori@0.29.0 (next/dist/compiled/og): MPL-2.0',
    ]);
  });

  it('keep the reviewed bundles within the policy and matchable', () => {
    expect(findCompiledViolations([], BUNDLES)).toEqual([]);
    for (const component of BUNDLES.flatMap((reviewed) => reviewed.components)) {
      // Code is matched by `name@version`, and a component without code is found by its files.
      expect(component.code ? component.version !== null : component.files.length > 0).toBe(true);
    }
  });

  it('list compiled packages and bundles before the platform section', () => {
    const inventory = renderInventory([], [], [], {
      packages: [
        { name: 'zod', version: '4.1.0', license: 'MIT', location: 'next/dist/compiled/zod' },
        {
          name: 'react-builtin',
          version: null,
          license: null,
          location: 'next/dist/compiled/react',
        },
      ],
      bundles: [bundle],
    });
    expect(inventory).toContain('## Compiled into installed packages (2)');
    expect(inventory).toContain(
      '| react-builtin | not recorded | not declared | next/dist/compiled/react |',
    );
    expect(inventory).toContain('## Bundled in next/dist/compiled/og (3)');
    expect(inventory).toContain('| Geist | 1.800 | OFL-1.1 | font.ttf |');
    expect(inventory).toContain('| satori | 0.29.0 | MPL-2.0 | — |');
    expect(comparableInventory(inventory)).toContain('## Bundled in next/dist/compiled/og');
    expect(renderInventory([], [], [])).toContain('## Compiled into installed packages (0)');
  });
});
