// Shared ESLint flat-config presets for every workspace package.
import comments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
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
  '**/next-env.d.ts',
  '**/*.d.json.ts',
  '**/drizzle/meta/**',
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

/**
 * @param {{ tsconfigRootDir: string; environment?: 'node' | 'browser' | 'isomorphic' }} options
 */
export function createConfig({ tsconfigRootDir, environment = 'isomorphic' }) {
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
    {
      files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
      extends: [tseslint.configs.disableTypeChecked],
      languageOptions: { globals: globals.node },
    },
    prettier,
  ]);
}
