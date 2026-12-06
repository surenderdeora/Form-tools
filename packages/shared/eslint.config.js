import { createConfig } from '@formtools/config/eslint';

export default [
  ...createConfig({ tsconfigRootDir: import.meta.dirname }),
  {
    files: ['src/i18n/check.ts'],
    rules: { 'no-console': 'off' },
  },
];
