import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    // Output generato: non è codice che scriviamo noi.
    ignores: [
      'dist',
      'dev-dist',
      'coverage',
      'src/routeTree.gen.ts',
      'src/lib/api/schema.d.ts'
    ]
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      // Type-checked: senza i tipi, ESLint non vede una promise non attesa,
      // ed è il difetto più frequente in un client che parla con un'API.
      tseslint.configs.recommendedTypeChecked,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    },
    rules: {
      // Una variabile inutilizzata è un residuo; il prefisso `_` è il modo
      // esplicito per dire «lo so, serve solo a scartare un parametro».
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }
      ],
      // Nessun errore ingoiato: specchio della regola del backend.
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' }
      ],
      'no-console': ['error', { allow: ['warn', 'error'] }]
    }
  },
  {
    // I file di test possono asserire su valori che i tipi non conoscono.
    files: ['src/**/*.{test,spec}.{ts,tsx}', 'src/test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off'
    }
  },
  {
    // File di configurazione in JS: nessuna informazione di tipo disponibile.
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node }
  },
  // Ultimo: spegne le regole di formattazione che entrerebbero in conflitto
  // con Prettier. Formatta Prettier, ESLint non ha voce in capitolo.
  prettierConfig
);
