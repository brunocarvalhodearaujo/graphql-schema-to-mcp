// ESLint flat config — Standard Style (JavaScript Standard) enforced via direct ESLint.
//
// Mantém o ruleset oficial do Standard (pacote `eslint-config-standard`, que exporta no
// formato legado eslintrc) mapeado para flat config: as 161 regras são reaproveitadas
// como estão; apenas `env`/`globals`/`plugins` são traduzidos para o formato flat.
// Camada TypeScript: parser + plugin oficiais `typescript-eslint` (recomended, sem
// type-aware linting — estilo é a camada deste gate; tipos já são cobertos por `tsc`).
// Política e arbitragem de overrides: skill `.agents/skills/standard-style` (SKILL.md §6).

import standard from 'eslint-config-standard'
import importPlugin from 'eslint-plugin-import'
import nPlugin from 'eslint-plugin-n'
import promisePlugin from 'eslint-plugin-promise'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// Plugins declarados pelo eslint-config-standard (regras import/*, n/*, promise/*).
const standardPlugins = {
  import: importPlugin,
  n: nPlugin,
  promise: promisePlugin
}

// Tradução do `env: { es2021, node }` + globals de browser do eslint-config-standard.
const standardGlobals = {
  ...globals.node,
  document: 'readonly',
  navigator: 'readonly',
  window: 'readonly'
}

export default [
  // Artefatos de build / gerados — nunca editados à mão (skill standard-style, Pitfall 5).
  {
    ignores: [
      'dist/**',
      'dist-examples/**',
      'coverage/**',
      'junit.xml'
    ]
  },

  // JavaScript (.js/.jsx/.mjs/.cjs): ruleset oficial do Standard.
  {
    files: ['**/*.js', '**/*.jsx', '**/*.mjs', '**/*.cjs'],
    languageOptions: {
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: 'module',
        ecmaFeatures: { jsx: true }
      },
      globals: standardGlobals
    },
    plugins: standardPlugins,
    rules: standard.rules
  },

  // TypeScript (.ts/.tsx): mesmo ruleset do Standard + parser/regras @typescript-eslint.
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { sourceType: 'module' },
      globals: standardGlobals
    },
    plugins: {
      ...standardPlugins,
      '@typescript-eslint': tseslint.plugin
    },
    rules: {
      // Regras de corretude TypeScript (preset recomendado, sem type-aware linting).
      ...Object.assign({}, ...tseslint.configs.recommended.map((c) => c.rules || {})),
      ...standard.rules,
      // Restaura a política do gate anterior (`ts-standard` usava exatamente esta opção):
      // `void promise` como statement é fire-and-forget deliberado e documentado no código
      // (src/apollo/listener.ts); a forma expressiva (`x = void y`) continua proibida.
      'no-void': ['error', { allowAsStatement: true }],
      // Conflitos canônicos core↔TypeScript (mesma arbitragem do eslint-config-standard-with-typescript):
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { args: 'after-used', argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_', varsIgnorePattern: '^_' }
      ],
      // Convenção do repo (além do Standard): ternário multi-linha mantém a condição na
      // linha do anchor e leva `?`/`:` no INÍCIO de cada linha de ramo; os demais operadores
      // seguem o padrão 'after'. Overrides são indexados pelo character do operador.
      'operator-linebreak': [
        'error',
        'after',
        { overrides: { '?': 'before', ':': 'before' } }
      ],
      'brace-style': ["error"]
    }
  },

  // Globals do Jest em arquivos de teste (describe/it/expect sem import — tipados via @types/jest).
  {
    files: ['**/*.spec.ts', '**/*.test.ts', '**/*.spec.js', '**/*.test.js', '**/*.spec.mjs', '**/*.test.mjs'],
    languageOptions: { globals: globals.jest }
  }
]
