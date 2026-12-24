import js from '@eslint/js';
import pluginImport from 'eslint-plugin-import';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  globalIgnores([
    '**/dist/**',
    '**/node_modules/**',
    '**/build/**',
    '**/coverage/**',
    '**/.turbo/**',
    '**/generated/**',
    '**/*.d.ts',
    '**/*.d.cts',
    '*.config.js',
    'pnpm-lock.yaml',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended, pluginImport.flatConfigs.recommended],
    languageOptions: {
      ecmaVersion: 'latest',
      parser: tseslint.parser,
      parserOptions: {
        tsconfigRootDir: import.meta.dirname,
        sourceType: 'module',
      },
    },
    rules: {
      ...pluginImport.configs.recommended.rules,
      ...pluginImport.configs.typescript.rules,
      'prefer-const': 'off',
      'import/no-unresolved': 'off',
      'no-unused-vars': 'off',
      /*       [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ], */
      'import/order': [
        'warn',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      'react/react-in-jsx-scope': 'off',
      '@typescript-eslint/array-type': 'error',
    },
  },

  {
    files: ['apps/back/**/*.ts', 'apps/ingestor/**/*.ts', 'packages/**/**/*.ts'],
    languageOptions: {
      globals: globals.node,
    },
  },

  {
    // COMMENT: Front-End
    // Electron renderer도 React라 루트(CI가 쓰는 설정)에서 react-hooks 규칙을 적용한다.
    files: ['apps/frontend/**/*.{ts,tsx}', 'apps/ricemc/**/*.{ts,tsx}', 'apps/electron/src/renderer/**/*.{ts,tsx}'],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs['recommended-latest'].rules,
      ...reactRefresh.configs.vite.rules,
    },
  },

  {
    files: ['packages/**/**/*.ts'],
  },
]);
