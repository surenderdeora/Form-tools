import { createConfig } from '@formtools/config/eslint';

export default [
  ...createConfig({ tsconfigRootDir: import.meta.dirname }),
  {
    // Command-line scripts report to the terminal.
    files: ['src/i18n/check.ts', 'src/i18n/write-fallback.ts'],
    rules: { 'no-console': 'off' },
  },
];
