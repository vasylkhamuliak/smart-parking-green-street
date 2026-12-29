// The linter has its own lock file because typescript-eslint does not support TypeScript 7 yet.
// TypeScript 6 is installed only here. Type checks and builds keep using version 7.
import js from '@eslint/js';
import next from '@next/eslint-plugin-next';
import hooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import ts from 'typescript-eslint';

const unused = { args: 'after-used', argsIgnorePattern: '^_', varsIgnorePattern: '^_' };

export default defineConfig(
  globalIgnores([
    '**/node_modules/',
    '**/.next/',
    '**/dist/',
    '**/generated/',
    '**/next-env.d.ts',
    '.claude/',
    '.agents/',
    'private-yard/',
    'test-results/',
    'playwright-report/',
  ]),
  js.configs.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: { 'no-empty': ['error', { allowEmptyCatch: true }] },
  },
  {
    files: ['**/*.{js,mjs}'],
    rules: { 'no-undef': 'off', 'no-unused-vars': ['error', unused] },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [ts.configs.recommended],
    rules: { '@typescript-eslint/no-unused-vars': ['error', unused] },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    extends: [next.configs['core-web-vitals']],
    plugins: { 'react-hooks': hooks },
    settings: { next: { rootDir: 'apps/web' } },
    // Only the classic rules: the others describe React Compiler, which this project does not use.
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'no-restricted-syntax': [
        'error',
        ...['JSXText[value=/\\p{L}/u]', 'JSXAttribute[name.name=/^(aria-label|title|placeholder|alt)$/] > Literal'].map(
          (selector) => ({ selector, message: 'Interface text belongs to apps/web/src/messages.' }),
        ),
      ],
    },
  },
  {
    // Tests build broken input on purpose, and Playwright fixtures need an empty pattern.
    files: ['**/test/**/*.ts', 'e2e/**/*.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off', 'no-empty-pattern': 'off' },
  },
);
