/**
 * Copyright (c) 2026-present, Bruno Carvalho de Araujo.
 * All rights reserved.
 *
 * ESLint flat config — template anotado espelhando a config do repo (`eslint.config.mjs` na raiz).
 * Skill: standard-style (.agents/skills/standard-style).
 *
 * QUANDO USAR:
 * - Este repo JÁ tem o gate wireado: `eslint.config.mjs` (raiz) + scripts `lint`/`lint:fix`
 *   no package.json (`templates/lint-snippets.json`). Use este template apenas como
 *   referência/espelho ao entender ou reproduzir o setup em outro projeto.
 * - Os CLIs `standard`/`ts-standard` NÃO são mais usados — foram removidos na migração
 *   para ESLint 9 direto (ver SKILL.md, Pitfall 1).
 *
 * DEPS NECESSÁRIAS (devDependencies):
 *   npm install -D eslint eslint-config-standard typescript-eslint globals \
 *     eslint-plugin-import eslint-plugin-n eslint-plugin-promise
 * Obs.: `eslint-config-standard@17` declara peer `eslint ^8`; o repo resolve com
 * `.npmrc` (`legacy-peer-deps=true`) + peers de runtime espelhados em devDependencies.
 */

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
  // Artefatos gerados / build — nunca editados à mão (SKILL.md, Pitfall 5).
  {
    ignores: [
      'dist/**',
      'dist-examples/**',
      'coverage/**',
      'junit.xml'
    ]
  },

  // JavaScript (.js/.jsx/.mjs/.cjs): ruleset oficial do Standard, reaproveitado literal.
  // O pacote `eslint-config-standard` exporta no formato legado eslintrc — só `env`/
  // `globals`/`plugins` são traduzidos para flat; as 161 regras vêm como estão.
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
      // Regras de corretude TypeScript (preset recomendado, sem type-aware linting —
      // tipos já são cobertos por `tsc`; estilo é a camada deste gate).
      ...Object.assign({}, ...tseslint.configs.recommended.map((c) => c.rules || {})),
      ...standard.rules,
      // Exemplo de override JUSTIFICADO no repo (política: sempre com comentário
      // apontando para a decisão na constitution / task notes — SKILL.md §5):
      'no-void': ['error', { allowAsStatement: true }],
      // Conflitos canônicos core↔TypeScript (mesma arbitragem do antigo
      // eslint-config-standard-with-typescript):
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { args: 'after-used', argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_', varsIgnorePattern: '^_' }
      ],
      // Convenção do repo: ternário multi-linha com `?`/`:` no INÍCIO dos ramos (overrides
      // indexados pelo character do operador); demais operadores seguem o padrão 'after'.
      'operator-linebreak': ['error', 'after', { overrides: { '?': 'before', ':': 'before' } }],
      // Reafina a regra core com options default (o base `standard.rules` traz stroustrup;
      // em TS o repo mantém o default 1tbs — decisão registrada na constitution/task notes).
      'brace-style': ['error']
    }
  },

  // Globals do Jest em arquivos de teste (describe/it/expect sem import — tipados via @types/jest).
  {
    files: ['**/*.spec.ts', '**/*.test.ts', '**/*.spec.js', '**/*.test.js', '**/*.spec.mjs', '**/*.test.mjs'],
    languageOptions: { globals: globals.jest }
  }
]