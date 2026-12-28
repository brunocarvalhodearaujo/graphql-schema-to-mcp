/**
 * Copyright (c) 2026-present, Bruno Carvalho de Araujo.
 * All rights reserved.
 *
 * ESLint flat config — alternativa unificada (JS + TS) ao CLI `standard`.
 * Skill: standard-style (.agents/skills/standard-style).
 *
 * QUANDO USAR:
 * - Caminho recomendado (menor atrito): `npm install -D standard ts-standard` e rodar
 *   `npx standard && npx ts-standard` (scripts prontos em templates/lint-snippets.json).
 *   O ts-standard embute o ruleset oficial eslint-config-standard-with-typescript —
 *   é o equivalente TypeScript mantido oficialmente pelo projeto standard.
 * - Este arquivo existe para quando o repo precisar de um único lugar para
 *   excluir/incluir regras (ex.: ignorar artefatos gerados, ajustar ignores por path).
 *
 * DEPS NECESSÁRIAS (devDependencies):
 *   npm install -D eslint eslint-config-standard @typescript-eslint/parser @typescript-eslint/eslint-plugin typescript globals
 */

import standard from 'eslint-config-standard'
import plugin from '@typescript-eslint/eslint-plugin'
import parser from '@typescript-eslint/parser'
import globals from 'globals'

export default [
  // Artefatos gerados / build — nunca editados à mão (SKILL.md, Pitfall 5).
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      'src/apollo/schemas/resolvers.d.ts' // saída do graphql-codegen; regenerado via `npm run codegen`
    ]
  },

  // Base: regras oficiais do Standard Style (JS). Não remapeie regras aqui sem
  // decisão registrada na constitution + notas da task (SKILL.md, seção 6).
  standard,

  // TypeScript (.ts/.tsx): parser oficial + regras @typescript-eslint.
  // Obs.: o set completo "Standard p/ TS" vive no package eslint-config-standard-with-typescript
  // (eslintrc-era) — se precisar dele integralmente, prefira o CLI `ts-standard`, que o empacota.
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parser,
      parserOptions: {
        project: ['./tsconfig.json'], // type-aware linting; tsconfig do repo (module node16)
        sourceType: 'module'
      },
      globals: globals.node
    },
    plugins: { '@typescript-eslint': plugin },
    rules: {
      ...plugin.configs.recommended.rules,
      // Exemplo de override JUSTIFICADO (política: sempre com comentário apontando
      // para a decisão na constitution / task notes):
      // 'some-rule': ['error', { /* ... */ }] // <-- motivo + referência
    }
  }
]
