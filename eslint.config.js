import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'research', 'data-bake', 'public'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // Hooks rules only for React components (law has a non-hook `useTest`).
    files: ['**/*.tsx'],
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    // The checker must stay independent of the engine: it re-measures final
    // geometry from scratch with its own float maths.
    files: ['src/checker/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['**/engine', '**/engine/**', '*/engine/*'], message: 'src/checker must not import src/engine (independent verifier).' },
          { group: ['clipper2-js', 'clipper2-js/*', '@countertype/clipper2-ts', '@countertype/clipper2-ts/*', '**/kernel'], message: 'src/checker must not use Clipper2 (independent float geometry).' },
        ],
      }],
    },
  },
);
