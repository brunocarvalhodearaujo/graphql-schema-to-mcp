# Standard Style Skill — graphql-schema-to-mcp

Política de estilo **obrigatória** para todo JavaScript/TypeScript do repositório: **JavaScript Standard Style** (https://standardjs.com/rules), verificada por **ESLint 9 + flat config** (`eslint.config.mjs` na raiz, ruleset oficial `eslint-config-standard` + camada `typescript-eslint`). Aplica a todo código — manual ou gerado por IA — em todas as fases do projeto (spec → plan → tasks → implementação), **sem exceções implícitas**.

## Structure

```
.agents/skills/standard-style/
├── SKILL.md                     # Main skill content (3 levels): política, gates, arbitragem
├── REFERENCE.md                 # Regras oficiais ✓/✗ em 16 exemplos + tooling + overrides
├── templates/
│   ├── compliant-module.js      # Scaffold de módulo JS aderente (copie e adapte)
│   └── lint-snippets.json       # Scripts npm do gate (eslint src / eslint --fix src) p/ package.json
├── config/
│   └── eslint.config.mjs        # Flat config anotada espelhando a do repo (Standard + @typescript-eslint)
└── README.md                    # This file
```

## Skill Content

### Level 1: Quick Reference (~800 tokens)

- Escopo de aplicação por tipo de arquivo — gate único para **toda** a árvore: `npm run lint` (= `eslint src`, JS + TS via flat config do repo); os CLIs `standard`/`ts-standard` foram removidos na migração
- Regras de ouro da política: aceite só com lint limpo; overrides comentados; constitution > Standard
- Cheat sheet das regras oficiais mais comuns + comandos de enforcement + checklist de review

### Level 2: Implementation Guide (~4500 tokens)

1. **Escopo obrigatório por fase** — spec-driven completo, código de IA incluído, exclusão de artefatos gerados (`dist/`, `dist-examples/`, `coverage/`, `junit.xml`)
2. **Tooling ESLint 9 + flat config** — ruleset `eslint-config-standard@^17` traduzido para flat (as 161 regras reaproveitadas literalmente), camada TS via preset `recommended` do `typescript-eslint@^8`, pin justificado de `no-void` e arbitragem canônica core↔TS; nota sobre `.npmrc legacy-peer-deps`
3. **Wiring no package.json** — scripts `lint`/`lint:fix` = `eslint src` / `eslint --fix src` (template pronto)
4. **Regras por categoria** — tabela de categories → exemplos em REFERENCE.md
5. **Overrides e arbitragem** — hierarquia constitution > Standard, documentação nas notas da task, formato de `eslint-disable` comentado + nomes de regra atuais (`no-require-imports`, não mais `no-var-requires`)
6. **Correção de dívida existente** — `lint:fix` + commit chore isolado na adoção
7. **Editores/agents** — `.editorconfig` já alinhado; lint como parte do definition of done

### Level 3: Deep Dive Resources

- Fonte autoritativa (https://standardjs.com/rules) e docs oficiais (FAQ, eslint-config-standard, typescript-eslint)
- Arquivos canônicos do repo que já praticam o estilo (`src/index.ts`, `src/errors.ts`, `src/schema-to-mcp.ts`) + config de lint real (`eslint.config.mjs`, `.npmrc`)
- Templates e configs empacotados

## Bundled Resources

### templates/compliant-module.js

Módulo JS de scaffold com todas as regras centrais em ação: cabeçalho de licença do repo, aspas simples, zero ponto e vírgula, camelCase, espaço antes dos parênteses de função, JSDoc nos exports, sem trailing commas. Copie como base para novos módulos e valide com `npm run lint`.

### templates/lint-snippets.json

Snippet de integração: scripts `"lint"`/`"lint:fix"` (`eslint src` / `eslint --fix src`) e o comando de instalação das devDependencies do gate, incluindo a observação sobre o `.npmrc` (`legacy-peer-deps=true`) exigido pelo peer `eslint ^8` do `eslint-config-standard@17`.

### config/eslint.config.mjs

Flat config anotada espelhando a do repo: ignores de artefatos gerados; bloco JS com as 161 regras de `standard.rules` + plugins do ruleset (`eslint-plugin-import/n/promise`) e globals node/browser; bloco TS com parser/regras `typescript-eslint` (preset recommended, sem type-aware linting) + overrides justificados (`no-void` com `allowAsStatement`, roteamento de `no-unused-vars`, `operator-linebreak: after` com override `'?'/':' → before` para ternários multi-linha, `brace-style` default); globals do Jest para arquivos de teste.

## Usage

1. **Read SKILL.md** — comece pelo Level 1 (regras de ouro + cheat sheet).
2. **Antes de escrever código**: consulte as regras da categoria na REFERENCE.md (ou apenas rode `lint:fix` depois).
3. **Adoção/atualização do gate (uma vez)**: instalar as devDependencies do Example 13 da REFERENCE.md → flat config + `.npmrc` → scripts do `templates/lint-snippets.json` no package.json → `npm run lint:fix` → commit `chore` isolado.
4. **Definition of done de qualquer mudança**: `npm run lint` + `npm run build` + `npm test`; overrides somente com justificativa na constitution + notas da task.

## Key Features

- ✅ Política explícita do repo, não genérica: escopo por extensão/fase, gate de review, hierarquia constitution > Standard
- ✅ Convenção extra do repo sobre o Standard: funções e blocos de controle (`if`/`else`, laços, `try`) nunca em linha única — sempre chaves + corpo expandido, documentada no cheat sheet/checklist do SKILL.md e nos Exemplos 4–6 e 12 da REFERENCE.md
- ✅ Convenção extra do repo **com enforcement automático**: ternário multi-linha mantém a condição na linha do anchor com `?`/`:` no início de cada linha de ramo — pin'a o override `'?'/':' → before` da regra `operator-linebreak` na flat config (`npm run lint` reprova a forma trailing e o `lint:fix` converte); ternários de linha única não são afetados
- ✅ Gate único via ESLint 9 flat config cobrindo JS **e** TS (ruleset oficial `eslint-config-standard` + `typescript-eslint`) — inclusive `.mjs/.cjs`; CLIs `standard`/`ts-standard` aposentados na doc
- ✅ Regras oficiais completas em cheat sheet ✓/✗ (REFERENCE.md), espelhadas em código real do repo (`src/index.ts`, `src/errors.ts`)
- ✅ Fluxo de override justificado pronto (formato `eslint-disable-next-line <rule> -- motivo`) + arbitragem documentada nas notas da task, com a tabela de renomeações de regra da migração ESLint 9
- ✅ Artefatos gerados (`dist/`, `dist-examples/`, `coverage/`, `junit.xml`) excluídos explicitamente via `ignores` da flat config
- ✅ Alinhado ao `.editorconfig` e aos artefatos do spec-driven (constitution, specs)

## Prerequisites

- Node.js (runtime do linter)
- DevDependencies do gate já instaladas: `eslint@^9`, `eslint-config-standard@^17`, `typescript-eslint@^8`, `globals`, `eslint-plugin-import/n/promise` + `.npmrc` com `legacy-peer-deps=true`
- Leitura recomendada: constitution (`.specify/memory/constitution.md`) para a política de arbitragem

## Related Skills

- Nenhuma skill irmã ativa neste repo — as convenções de domínio GraphQL/MCP vivem nos artefatos spec-driven (constitution, specs, contracts); esta skill é a camada transversal de estilo

## Support

1. Revise o Level 2 do SKILL.md (seções 5 e 6 cobrem overrides e nomes de regra atuais) e os Exemplos 13–15 da REFERENCE.md
2. Compare com os arquivos canônicos do repo listados no Level 3 (`src/index.ts`, `eslint.config.mjs`) — o estilo já é praticado; a skill o torna política
3. Dúvida sobre uma regra específica: https://standardjs.com/rules (fonte autoritativa) + Exemplos 2–12 da REFERENCE.md

---

**Created**: 2026-12-28
**Updated**: 2026-12-28 (convenções "nunca em linha única" estendidas a blocos de controle — `if`/`else`, laços, `try`; ternário multi-linha canônico com condição no anchor e `?`/`:` à esquerda, com enforcement automático via override `operator-linebreak`)
**Version**: 2.2.0
**Category**: Code Quality / Standards
**Difficulty**: Beginner
**Estimated Time**: 30 minutes