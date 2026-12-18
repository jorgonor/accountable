import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactPlugin from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
    {
        ignores: [
            'node_modules/**',
            'dist/**',
            '.venv/**',
            '__pycache__/**',
            '*.db',
            '*.sqlite*',
        ],
    },
    {
        files: ['frontend/**/*.{ts,tsx}'],
        languageOptions: {
            parser: tseslint.parser,
            parserOptions: {
                ecmaVersion: 'latest',
                sourceType: 'module',
            },
            globals: {
                ...globals.browser,
                RequestInit: 'readonly',
                RequestInfo: 'readonly',
                process: 'readonly',
            },
        },
        plugins: {
            '@typescript-eslint': tseslint.plugin,
            react: reactPlugin,
            'react-hooks': reactHooks,
            'jsx-a11y': jsxA11y,
        },
        settings: {
            react: { version: '19' },
        },
        rules: {
            ...js.configs.recommended.rules,
            ...reactPlugin.configs.recommended.rules,
            ...reactHooks.configs.recommended.rules,
            ...jsxA11y.configs.recommended.rules,
            // React 19 uses the automatic JSX runtime, so React need not be in scope.
            'react/react-in-jsx-scope': 'off',
            // Keep functions simple: max cyclomatic complexity of 15.
            complexity: ['error', { max: 15 }],
            // Core ESLint's no-unused-vars doesn't understand TypeScript function
            // type-annotation parameter names (e.g. (activity: Activity) => void).
            // The TypeScript-aware rule does, while keeping the same strictness.
            'no-unused-vars': 'off',
            '@typescript-eslint/no-unused-vars': [
                'error',
                { args: 'after-used' },
            ],
        },
    },
    prettier,
);
