# Standard Style Skill — recipe-server

Política de estilo **obrigatória** para todo JavaScript/TypeScript do repositório: **JavaScript Standard Style** (https://standardjs.com/rules), verificada pelo linter `standard` (`npx standard`) e pela integração oficial com TypeScript (`ts-standard` / ESLint + eslint-config-standard). Aplica a todo código — manual ou gerado por IA — em todas as fases do projeto (spec → plan → tasks → implementação), **sem exceções implícitas**.

## Structure

```
.agents/skills/standard-style/
├── SKILL.md                     # Main skill content (3 levels): política, gates, arbitragem
├── REFERENCE.md                 # Regras oficiais ✓/✗ em 16 exemplos + tooling + overrides
├── templates/
│   ├── compliant-module.js      # Scaffold de módulo JS aderente (copie e adapte)
│   └── lint-snippets.json       # Scripts npm + "standard".ignore + config do ts-standard p/ package.json
├── config/
│   └── eslint.config.mjs        # ESLint flat config anotado (JS via standard + TS via @typescript-eslint)
└── README.md                    # This file
```

## Skill Content

### Level 1: Quick Reference (~800 tokens)

- Escopo de aplicação por tipo de arquivo (`.js/.jsx/.mjs/.cjs` → `standard`; `.ts/.tsx` → `ts-standard`) e por fase do projeto
- Regras de ouro da política: aceite só com lint limpo; overrides comentados; constitution > Standard
- Cheat sheet das regras oficiais mais comuns + comandos de enforcement + checklist de review

### Level 2: Implementation Guide (~4500 tokens)

1. **Escopo obrigatório por fase** — spec-driven completo, código de IA incluído, exclusão de artefatos gerados
2. **Tooling `standard`** — CLI oficial, globs, auto-fix, limites (regras não remapeáveis)
3. **TypeScript enforcement** — `ts-standard` (variante oficial) vs ESLint direto (`config/eslint.config.mjs`)
4. **Wiring no package.json** — scripts `lint`/`lint:fix` + ignores (template pronto)
5. **Regras por categoria** — tabela de categories → exemplos em REFERENCE.md
6. **Overrides e arbitragem** — hierarquia constitution > Standard, documentação nas notas da task, formato de `eslint-disable` comentado
7. **Correção de dívida existente** — `lint:fix` + commit chore isolado na adoção
8. **Editores/agents** — `.editorconfig` já alinhado; lint como parte do definition of done

### Level 3: Deep Dive Resources

- Fonte autoritativa (https://standardjs.com/rules) e demais docs oficiais (FAQ, ts-standard, eslint-config-standard)
- Arquivos canônicos do repo que já praticam o estilo (`src/index.ts`, `codegen.ts`, `src/apollo/schemaLoader.ts`)
- Templates e configs empacotados

## Bundled Resources

### templates/compliant-module.js

Módulo JS de scaffold com todas as regras centrais em ação: cabeçalho de licença do repo, aspas simples, zero ponto e vírgula, camelCase, espaço antes dos parênteses de função, JSDoc nos exports, sem trailing commas. Copie como base para novos módulos e valide com `npx standard`.

### templates/lint-snippets.json

Snippet de integração: scripts `"lint"`/`"lint:fix"` (`standard && ts-standard`), campo `"standard".ignore` (dist + artefatos de codegen) e config do `ts-standard` apontando ao `./tsconfig.json`. Inclui o comando de instalação das devDependencies.

### config/eslint.config.mjs

Flat config anotada para a via ESLint unificada: base `standard` (JS) + parser/@typescript-eslint com type-aware linting para `.ts/.tsx`, ignores de artefatos gerados (`dist/`, `src/apollo/schemas/resolvers.d.ts`) e comentário-modelo de override justificado. Para o caminho mais simples, o CLI `ts-standard` é recomendado — este arquivo é para quando o repo precisar controlar regras num único lugar.

## Usage

1. **Read SKILL.md** — comece pelo Level 1 (regras de ouro + cheat sheet).
2. **Antes de escrever código**: consulte as regras da categoria na REFERENCE.md (ou apenas rode `lint:fix` depois).
3. **Adoção do gate (uma vez)**: `npm install -D standard ts-standard` → copie os campos de `templates/lint-snippets.json` para o package.json → `npm run lint:fix` → commit `chore` isolado.
4. **Definition of done de qualquer mudança**: `npm run lint` + `npm run build` + `npm test`; overrides somente com justificativa na constitution + notas da task.

## Key Features

- ✅ Política explícita do repo, não genérica: escopo por extensão/fase, gate de review, hierarquia constitution > Standard
- ✅ Cobre JS **e** TS com as vias oficiais (`standard` CLI; `ts-standard`/ESLint oficial) — inclusive `.mjs/.cjs`
- ✅ Regras oficiais completas em cheat sheet ✓/✗ (REFERENCE.md), espelhadas em código real do repo
- ✅ Fluxo de override justificado pronto (formato `eslint-disable-next-line <rule> -- motivo`) + arbitragem documentada nas notas da task
- ✅ Artefatos gerados (codegen/resolvers.d.ts, dist) excluídos explicitamente — coerente com o build existente
- ✅ Alinhado ao `.editorconfig` e às convenções das skills irmãs (`apollo-graphql`)

## Prerequisites

- Node.js (runtime do linter; container do repo usa Node 24 alpine)
- DevDependencies a instalar na adoção: `standard`, `ts-standard` (e `eslint eslint-config-standard @typescript-eslint/* typescript globals` apenas se for pela via ESLint unificada)
- Leitura recomendada: skill `apollo-graphql` (convenções de domínio — combine as duas para o DoD completo)

## Related Skills

- `apollo-graphql` — convenções GraphQL do repo (typeDefs, resolvers, codegen); esta skill é a camada transversal de estilo
- Skills citadas por ela: `project-structure`, `graphql-api-design` (arquitetura e fundamentos conceituais)

## Support

1. Revise o Level 2 do SKILL.md (seções 6 e 7 cobrem overrides e adoção) e os Exemplos 13–15 da REFERENCE.md
2. Compare com os arquivos canônicos do repo listados no Level 3 (`src/index.ts`, `codegen.ts`) — o estilo já é praticado; a skill o torna política
3. Dúvida sobre uma regra específica: https://standardjs.com/rules (fonte autoritativa) + Exemplos 2–12 da REFERENCE.md

---

**Created**: 2026-12-28
**Version**: 1.0.0
**Category**: Code Quality / Standards
**Difficulty**: Beginner
**Estimated Time**: 30 minutes
