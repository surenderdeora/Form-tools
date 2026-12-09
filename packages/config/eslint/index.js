// Shared ESLint flat-config presets for every workspace package.
import comments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import eslintReact from '@eslint-react/eslint-plugin';
import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import prettier from 'eslint-config-prettier/flat';
import { defineConfig, globalIgnores } from 'eslint/config';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export const IGNORED_PATHS = [
  '**/node_modules/**',
  '**/dist/**',
  '**/.next/**',
  '**/.turbo/**',
  '**/coverage/**',
  '**/.vitest/**',
  '**/playwright-report/**',
  '**/test-results/**',
  '**/.lighthouseci/**',
  '**/next-env.d.ts',
  '**/*.d.json.ts',
  '**/drizzle/meta/**',
  // Files copied from packages before dev and build (ADR-0064).
  '**/public/engine/**',
];

/** Rules shared by every TypeScript package (AGENTS.md §0.5 quality bar). */
export const STRICT_RULES = {
  '@typescript-eslint/ban-ts-comment': [
    'error',
    { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true, 'ts-check': false },
  ],
  '@typescript-eslint/no-explicit-any': 'error',
  '@typescript-eslint/no-non-null-assertion': 'error',
  '@typescript-eslint/consistent-type-imports': 'error',
  '@typescript-eslint/no-unused-vars': [
    'error',
    {
      argsIgnorePattern: '^_',
      varsIgnorePattern: '^_',
      caughtErrors: 'all',
      caughtErrorsIgnorePattern: '^_',
    },
  ],
  '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
  '@typescript-eslint/switch-exhaustiveness-check': 'error',
  '@eslint-community/eslint-comments/require-description': ['error', { ignore: [] }],
  '@eslint-community/eslint-comments/no-unlimited-disable': 'error',
  'no-warning-comments': [
    'error',
    { terms: ['todo', 'fixme', 'xxx', 'hack'], location: 'anywhere' },
  ],
  'no-console': 'error',
  eqeqeq: ['error', 'always'],
  'object-shorthand': 'error',
  'prefer-template': 'error',
};

/** Promotes every rule of a preset to "error": warnings are never ignored (AGENTS.md §16). */
function asErrors(rules) {
  return Object.fromEntries(
    Object.entries(rules).map(([name, setting]) => [
      name,
      Array.isArray(setting) ? ['error', ...setting.slice(1)] : setting === 'off' ? 'off' : 'error',
    ]),
  );
}

/**
 * @param {{
 *   tsconfigRootDir: string;
 *   environment?: 'node' | 'browser' | 'isomorphic';
 *   react?: boolean;
 *   next?: boolean;
 * }} options
 */
export function createConfig({
  tsconfigRootDir,
  environment = 'isomorphic',
  react = false,
  next = false,
}) {
  const hooks = reactHooks.configs.flat['recommended-latest'];
  const nextVitals = nextPlugin.configs['core-web-vitals'];
  // ADR-0005: ESLint 10-compatible equivalents of the plugins bundled by eslint-config-next.
  const reactStrict = eslintReact.configs['strict-type-checked'];
  // eslint-plugin-react-hooks owns the hook rules; drop @eslint-react's overlapping ones.
  const reactHooksOverlap = eslintReact.configs['disable-conflict-eslint-plugin-react-hooks'];
  const a11y = jsxA11y.configs.strict;
  const reactFiles = ['**/*.ts', '**/*.tsx'];
  const envGlobals =
    environment === 'node' ? globals.node : environment === 'browser' ? { ...globals.browser } : {};
  return defineConfig([
    globalIgnores(IGNORED_PATHS),
    js.configs.recommended,
    tseslint.configs.strictTypeChecked,
    tseslint.configs.stylisticTypeChecked,
    comments.recommended,
    {
      linterOptions: { reportUnusedDisableDirectives: 'error' },
      languageOptions: {
        parserOptions: { projectService: true, tsconfigRootDir },
        globals: envGlobals,
      },
      rules: STRICT_RULES,
    },
    ...(react
      ? [
          { files: reactFiles, plugins: hooks.plugins, rules: asErrors(hooks.rules) },
          {
            files: reactFiles,
            plugins: reactStrict.plugins,
            settings: reactStrict.settings,
            rules: { ...asErrors(reactStrict.rules), ...reactHooksOverlap.rules },
          },
          {
            files: ['**/*.tsx'],
            plugins: a11y.plugins,
            languageOptions: a11y.languageOptions,
            rules: asErrors(a11y.rules),
          },
        ]
      : []),
    ...(next ? [{ plugins: nextVitals.plugins, rules: asErrors(nextVitals.rules) }] : []),
    {
      files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
      extends: [tseslint.configs.disableTypeChecked],
      languageOptions: { globals: globals.node },
    },
    prettier,
  ]);
}
