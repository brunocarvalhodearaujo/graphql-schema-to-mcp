---
name: standard-style
description: Mandatory JavaScript/TypeScript code style for this repo — JavaScript Standard Style (https://standardjs.com/rules) enforced by the `standard` linter (`npx standard`) and its official TypeScript variant (`ts-standard` / ESLint + eslint-config-standard). Applies to every .js/.jsx/.mjs/.cjs/.ts/.tsx file in every project phase (spec → plan → tasks → implementation), including AI-generated code. Use when writing, generating, refactoring or reviewing any JS/TS file, wiring lint scripts/configs, handling `eslint-disable` overrides, or arbitrating conflicts between Standard rules and the constitution.
---

# Standard Style — JavaScript/TypeScript (recipe-server)

Esta skill define a **política de estilo de código obrigatória** deste repositório: toda implementação em JavaScript ou TypeScript DEVE seguir o **Standard Style**, conforme as regras oficiais documentadas em https://standardjs.com/rules (resumo oficial do linter `standard`). A conformidade é verificada pelo linter via `npx standard` (ou pela integração oficial do Standard com ESLint) — nenhum arquivo pode ser aceito em code review se o linter reportar erros.

> O repositório **já segue este estilo de forma natural** (sem ponto e vírgula, aspas simples, indentação de 2 espaços, camelCase). Esta skill transforma a prática em **política explícita**: escopo, enforcement, overrides justificados e arbitragem com a constitution. As convenções de domínio GraphQL (typeDefs/resolvers/codegen) continuam cobertas pela skill `apollo-graphql` — esta é a camada transversal de estilo.

## Level 1: Quick Reference (~800 tokens)

### Escopo de aplicação

| Tipo de arquivo | Ferramenta de verificação | Comando |
|---|---|---|
| `.js`, `.jsx`, `.mjs`, `.cjs` | `standard` (CLI oficial) | `npx standard` |
| `.ts`, `.tsx` (+ JS via tsconfig) | `ts-standard` (variante oficial para TypeScript) | `npx ts-standard` |
| Alternativa unificada (JS+TS) | ESLint + `eslint-config-standard` (+ `@typescript-eslint`) | `npx eslint .` — template em `config/eslint.config.mjs` |

**Fases do projeto**: todo código produzido em **spec → plan → tasks → implementação** deve ser aderente às regras, **sem exceções implícitas** — incluindo código gerado por IA (templates de `.specify/`, prompts, codegen de agentes) e código escrito manualmente.

### Regras de ouro (golden rules)

1. **Toda** implementação JS/TS no repositório segue o Standard Style — sem exceções implícitas.
2. **Critério de aceite**: `npx standard` (+ variante TS para `.ts/.tsx`) deve reportar **zero erros**. Esse é o gate obrigatório de code review.
3. Regra do Standard em conflito com decisão registrada na **constitution** → a constitution prevalece; o desvio é **explicitamente justificado** na constitution ou nos planos e **documentado na seção de notas da task correspondente**.
4. Override de linter (`eslint-disable`) exige **comentário explicando o motivo** (referência à constitution/task) — nunca disable sem justificativa.
5. Prefira `standard --fix` / `ts-standard --fix` a desabilitar qualquer regra; correção automática antes de review.

### Cheat sheet — regras oficiais mais comuns (✓ ok / ✗ avoid)

| Regra | ✓ | ✗ |
|---|---|---|
| Ponto e vírgula (nunca) | `console.log('hi')` | `console.log('hi');` |
| Aspas simples (exceto p/ escapar; template só c/ interpolação) | `'hello'` | `"hello"`, `` `hello` `` |
| Indentação 2 espaços, sem tabs/whitespace de fim de linha, arquivo termina em newline | — | tabs, linhas em branco múltiplas |
| Igualdade estrita (`x == null` é a única exceção) | `name === 'John'` | `name == 'John'` |
| Espaço após keywords / antes de parênteses de função / dentro de blocos | `if (x) { foo () {} }` | `if(x){foo() {}}` |
| camelCase em variáveis/funções; construtores com inicial maiúscula | `myFunction`, `new Animal()` | `my_function`, `new animal()` |
| Sem commas trailing, vírgula no fim da linha | `{ a: 1 }` | `{ a: 1, }` |
| Operadores infix spacing; `?`/`:` de ternário em linhas próprias (multi-linha) | `'a' + b`, `\n  ? x\n  : y` | `'a'+b`, `cond ?\n  x :\n  y` |
| Sem `eval`/implied eval/`new Function`/`debugger`; só `throw new Error(...)` | `use [prop]`, `throw new Error('x')` | `eval()`, `throw 'x'` |
| Uma declaração por statement (`one-var`); sem reassign de `const`; sem init `= undefined` | — | `let a = 1, b = 2` |
| Sem variáveis não usadas; sem código inalcançável; `switch` com `break` (ou `// fallthrough`) | — | unused vars, unreachable code |
| Classes derivadas chamam `super()` antes de `this`; sem membros duplicados | — | `extends` sem `super()` |

Lista completa e categorizada: **REFERENCE.md** (Exemplos 2–12, com trechos ✓/✗ das regras oficiais).

### Enforcement — comandos essenciais

```bash
npx standard            # JS/JSX/MJS/CJS de todo o repo (zero erros = aprovado)
npx standard --fix      # correção automática (prefira sempre a desabilitar regra)
npx ts-standard         # TS/TSX (+ JS) usando o projeto do tsconfig.json
npx eslint .            # alternativa unificada via config/eslint.config.mjs (template)

# Após wire no package.json (templates/lint-snippets.json):
npm run lint            # gate único: standard && ts-standard
npm run lint:fix        # correção automática dos dois
```

### Checklist essencial — antes de aceitar código (review/PR/merge)

- [ ] Todo arquivo tocado passa em `npx standard` **e** na variante TS para `.ts/.tsx`, sem erros
- [ ] Nenhum `eslint-disable` sem comentário com motivo + referência (constitution/task notes)
- [ ] Desvios do Standard (se existirem) estão justificados na constitution e documentados na seção de notas da task
- [ ] Novos arquivos seguem o template do repo: cabeçalho de licença (`Copyright (c) 2026-present, Bruno Carvalho de Araujo.`), camelCase, imports com `import type` para tipos
- [ ] Artefatos gerados (`src/apollo/schemas/resolvers.d.ts`, `dist/`) excluídos do lint via config ignore — não são "corrigidos à mão"

### Naming quick reference (convenções do repo, compatíveis com o Standard)

| Item | Convenção | Exemplo real |
|---|---|---|
| Variáveis/funções/arquivos de módulo | camelCase (regra `camelcase` do Standard) | `schemaLoader`, `dataSources` |
| Classes/constructores | PascalCase (`new-cap`) | `RedisCache`, `GraphQLError` |
| Constantes exportadas (eventos PubSub, env keys) | SCREAMING_SNAKE_case (convenção do repo; não regida pelo Standard) | `REPAIR_DICOM_STUDY` |
| Imports de tipos | `import type { ... } from '...'` | resolvers GraphQL |
| Objeto de config inline | chave, espaço, valor (`key: value`) — `key-spacing` | `{ port: 2650 }` |

---

## Level 2: Implementation Guide (~4500 tokens)

> **📚 Exemplos completos**: veja [REFERENCE.md](./REFERENCE.md) para os trechos ✓/✗ das regras oficiais, wiring de tooling e o fluxo de overrides justificados.

### 1. Escopo obrigatório por fase do projeto

A política cobre **todo o ciclo spec-driven** deste repo (`.specify/` + comandos `speckit.*`):

- **Spec/plan/tasks**: exemplos de código embutidos em artefatos (templates, prompts) já devem nascer aderentes — um snippet fora do estilo vira erro de lint no primeiro `npm run lint`, não uma exceção aceitável.
- **Implementação**: todo `.js/.jsx/.mjs/.cjs/.ts/.tsx` do repo é verificado; código gerado por IA tem a **mesma** aderência exigida de código manual.
- **Exclusões legítimas**: apenas artefatos **gerados** (ex.: `src/apollo/schemas/resolvers.d.ts` do codegen, `dist/`) ficam fora do lint via config ignore — eles não são editados à mão, logo não são "código do projeto" para fins de review.

*See [REFERENCE.md](./REFERENCE.md#example-13) for the TypeScript enforcement variant.*
*See [REFERENCE.md](./REFERENCE.md#example-14) for commands and CI/review gates.*

### 2. Tooling de enforcement — `standard` (JS/JSX/MJS/CJS)

O `standard` é o linter oficial: usa ESLint internamente com as regras do Standard embutidas, ignora por padrão `node_modules`, pastas que começam com `.` e arquivos minificados, e aceita globs (`npx standard "src/**/*.mjs"`). Correção automática: `--fix`. Regras não podem ser remapeadas ("I disagree with rule X" → resposta oficial: **não**), então a única via de override é o mecanismo de desabilitação do ESLint com justificativa (seção 6).

*See [REFERENCE.md](./REFERENCE.md#example-14) for the full command surface.*

### 3. Tooling para TypeScript — `ts-standard` / ESLint oficial

O `standard` **não faz parse de `.ts/.tsx`** out-of-the-box. A via oficialmente mantida é o `ts-standard` (mesmo engine + `eslint-config-standard-with-typescript`, com regras TS específicas do `@typescript-eslint`), configurado pelo projeto do `tsconfig.json`. Alternativa para controle fino: ESLint direto com `eslint-config-standard` + parser/rules do TypeScript — template anotado em `config/eslint.config.mjs`.

**Importante**: o build deste repo (`tsc --noEmitOnError`) já valida tipos; o lint adiciona a camada de **estilo**. Ambos são necessários: tipos ≠ estilo.

*See [REFERENCE.md](./REFERENCE.md#example-13) for setup and the ESLint alternative.*

### 4. Wiring no package.json (scripts + config)

Adicione os scripts de lint e o ignore de artefatos gerados ao `package.json` — snippet pronto em `templates/lint-snippets.json`:

```json
"lint": "standard && ts-standard",
"lint:fix": "standard --fix && ts-standard --fix"
```

Mais o campo `"standard": { "ignore": ["dist/**", "src/apollo/schemas/resolvers.d.ts"] }` e, para o `ts-standard`, a chave `"ts-standard"` apontando ao projeto (`./tsconfig.json`).

*See [templates/lint-snippets.json](./templates/lint-snippets.json) for the complete snippet.*

### 5. Regras por categoria (cheat sheet detalhado → REFERENCE.md)

| Categoria | Regras principais | Onde ver |
|---|---|---|
| Strings/aspas | `quotes`, `no-template-curly-in-string`, escapes | [Example 2](./REFERENCE.md#example-2) |
| Semicolons/ASI | `semi` (never), gotcha de linha iniciando com `[` `(` `` ` `` `+` | [Example 3](./REFERENCE.md#example-3) |
| Espacamento | `indent`, `space-infix-ops`, `comma-spacing`, `key-spacing`, `block-spacing`, `brace-style`, `no-trailing-spaces`, `eol-last`, `padded-blocks`, `dot-location` | [Example 5](./REFERENCE.md#example-5) |
| Funções/declarações | `space-before-function-paren`, `camelcase`, `new-cap`, `func-call-spacing`, `handle-callback-err`, `no-inner-declarations`, `space-unary-ops`, `yield-star-spacing` | [Example 6](./REFERENCE.md#example-6) |
| Variáveis/escopo | `no-unused-vars`, `one-var`, `no-const-assign`, `no-redeclare`, `no-undef-init`, `no-shadow-restricted-names` | [Example 7](./REFERENCE.md#example-7) |
| Objetos/arrays | `comma-dangle` (never), `comma-style`, `object-property-newline`, `no-dupe-keys`, `no-sparse-arrays`, `rest-spread-spacing`, `accessor-pairs` | [Example 8](./REFERENCE.md#example-8) |
| Classes | `constructor-super`, `no-this-before-super`, `no-dupe-class-members`, `no-useless-constructor` | [Example 9](./REFERENCE.md#example-9) |
| Imports/exports | `no-duplicate-imports`, `no-useless-rename` (+ convenção de ordem do repo) | [Example 10](./REFERENCE.md#example-10) |
| Segurança/correção | `no-eval`, `no-implied-eval`, `no-new-func`, `no-caller`, `no-proto`, `no-octal`, `no-debugger`, `no-with`, `throw` apenas `Error` | [Example 11](./REFERENCE.md#example-11) |
| Controle de fluxo | `curly`, `no-fallthrough` (+ `// fallthrough`), `operator-linebreak` (ternário), `no-unreachable`, `eqeqeq` | [Example 12](./REFERENCE.md#example-12) |

### 6. Overrides e arbitragem — constitution > Standard

Hierarquia oficial de decisão quando uma regra do Standard conflita com uma decisão registrada na **constitution** deste projeto:

1. **A constitution prevalece.** O desvio é explicitamente justificado na constitution (ou nos planos, quando a decisão nasce ali).
2. **Documente o desvio na seção de notas da task correspondente** — o que divergiu, por quê, e qual regra do Standard foi contornada.
3. **Override de linter exige comentário**: `eslint-disable` só é aceito com motivo explícito apontando para a justificativa:

```js
/* eslint-disable-next-line dot-location -- <motivo>: decisão registrada na constitution §X / task Y notas */
```

4. Nunca remapeie regras globais (`standard-eject`, configs custom) para "resolver" um conflito pontual — isso dilui a política; use o fluxo acima.

*See [REFERENCE.md](./REFERENCE.md#example-15) for the override workflow with before/after.*

### 7. Correção de dívida existente (adoção)

O código atual do repo já segue o estilo na maior parte (`src/index.ts`, `codegen.ts`, modelos). Ao ativar o gate, rode primeiro `npm run lint:fix` e revise o diff num commit isolado (`chore: apply standard style`) — correções automáticas antes de qualquer refactor manual. **Nunca** commite `eslint-disable` para "limpar" debt alheio sem justificativa registrada (seção 6).

*See [REFERENCE.md](./REFERENCE.md#example-14) for fix commands.*

### 8. Editores, agents e o fluxo spec-driven

- **Editor**: a extensão ESLint do VS Code + `config/eslint.config.mjs` dá feedback inline; alternative: format-on-save chamando `standard --fix`. O `.editorconfig` do repo já espelha as regras estruturais do Standard (2 espaços, LF, newline final, sem trailing whitespace) — mantenha os dois alinhados se mudar um.
- **Agentes de IA**: nas fases spec/plan/tasks e na geração de código, o agente deve tratar `npx standard` como parte do "definition of done" junto com build/testes — estilo não é sugestão, é critério de aceite.

## Examples

### Basic Usage — novo módulo aderente

Copie `templates/compliant-module.js` (JS) como scaffold: cabeçalho de licença do repo, imports com aspas simples e `import type`, funções camelCase com espaço antes dos parênteses, objetos sem trailing commas, `===`. Para TS, espelhe o shape em qualquer arquivo de `src/` (ex.: `codegen.ts`) e valide com `npx ts-standard`.

### Advanced Usage — violação encontrada no review

Dois caminhos, nesta ordem: (1) corrigir (`--fix` ou manual); (2) se a correção conflita com decisão da constitution, seguir o fluxo de arbitragem da seção 6 (justificar na constitution → registrar nas notas da task → `eslint-disable` comentado). Detalhes com exemplos em [REFERENCE.md](./REFERENCE.md#example-15).

### Integration Example

Pipeline completo do repo: escrever/gerar código → `npm run lint` (gate) → `npm run build` (prebuild codegen + tsc) → `npm test` (jest, cobertura 95%). O gate de review aceita o PR somente com lint limpo nos arquivos tocados; overrides comentados contam como aceitos **apenas** quando a justificativa na constitution/task existe.

See `templates/` and `config/` for complete working examples.

## Integration Points

This skill integrates with:

### Upstream Dependencies

- **Tools**: `standard` (CLI oficial, ESLint embutido), `ts-standard` (variante TypeScript oficialmente mantida; usa `eslint-config-standard-with-typescript` + `@typescript-eslint`), ESLint 9 flat config (`config/eslint.config.mjs` template)
- **Prerequisites**: `.editorconfig` já alinhado ao Standard; política de código do projeto (constitution) para arbitragem de conflitos

### Downstream Consumers

- **Code review/merge gate**: critério objetivo de aceite (`npx standard` sem erros + overrides justificados)
- **Fluxo spec-driven** (`.specify/`, comandos `speckit.*`): templates e código gerado em todas as fases nascem aderentes
- **CI/pre-commit**: scripts `lint`/`lint:fix` do `package.json` (template pronto)

### Related Skills

- [apollo-graphql](../apollo-graphql/SKILL.md) — convenções de domínio GraphQL (typeDefs, resolvers, codegen); combine com esta skill para o "definition of done" completo de qualquer mudança de código
- Skills `project-structure` / `graphql-api-design` referenciadas pela apollo-graphql (arquitetura e fundamentos conceituais)

### Common Integration Patterns

1. **Adoção do gate**: `npm install -D standard ts-standard` → scripts em `package.json` (`templates/lint-snippets.json`) → `lint:fix` inicial → commit `chore` isolado
2. **Loop diário**: escrever código → `lint:fix` antes do build (estilo nunca bloqueia funcionalmente se corrigido automaticamente)
3. **Conflito com constitution**: justificar na constitution → registrar nas notas da task → override comentado (seção 6)

## Common Pitfalls

### Pitfall 1: Lintar só JS e esquecer TypeScript

**Problem:** `npx standard` silenciosamente ignora `.ts/.tsx` — código TS fora do estilo passa "limpo" no review.
**Solution:** use `ts-standard` (ou o ESLint unificado de `config/eslint.config.mjs`) para toda a árvore; o script `lint` deste repo roda os dois.

### Pitfall 2: `eslint-disable` sem justificativa

**Problem:** viola explicitamente esta política — disables viram ruído e escondem dívida.
**Solution:** todo disable leva comentário com motivo + referência à constitution/task notes (seção 6 / [Example 15](./REFERENCE.md#example-15)). Desabilite o menor escopo possível (`eslint-disable-next-line`, não file-wide).

### Pitfall 3: Gotcha de ASI — linha iniciando com `[`, `(`, backtick ou operadores binários

**Problem:** semicolons ausentes + linha que começa com `` ` ``/`[`/`(`/`+` quebram o parse (ex.: template literal no início de linha vira continuação da anterior).
**Solution:** prefira **reestruturar** o código ( atribua a um intermediário) em vez de prefixar `;`; se inevitável, siga o padrão oficial (`;(function () {...}())`). Nunca desligue a regra `no-unexpected-multiline`.

### Pitfall 4: Trailing commas e aspas duplas vindos de hábitos/AI defaults

**Problem:** muitos geradores de código e configs de outros projetos emitem `";"`/`"..."`/trailing commas — o padrão aqui é o oposto.
**Solution:** rode `lint:fix` antes do review; trate erro de estilo como bug de build, não como sugestão.

### Pitfall 5: Lintar artefatos gerados

**Problem:** `src/apollo/schemas/resolvers.d.ts` (codegen) e `dist/` não são editáveis à mão; "corrigi-los" seria perdido no próximo codegen.
**Solution:** exclude via `"standard": { "ignore": [...] }` / config ESLint (templates já incluem).

### Pitfall 6: Desviar da regra sem registrar a decisão

**Problem:** conflito silencioso com a constitution gera inconsistência entre arquivos e review arbitrário.
**Solution:** a hierarquia é **constitution > Standard**: justifique na constitution, documente nas notas da task, então aplique o override comentado (seção 6).

### Other pitfalls (resumo)

- Remapear regras globais (`standard-eject`/configs custom) para contornar um conflito pontual — use o fluxo de arbitragem.
- Descrever a política só no chat/review: ela vive nesta skill + constitution; mantenha as referências sincronizadas.
- Esquecer que `handle-callback-err` exige tratar o parâmetro `err` (ex.: callback de leitura/IO) — não suprima com disable sem registro.

**Best Practices:**

- Trate `npx standard` como parte do definition of done, junto com build e testes.
- Corrija automaticamente primeiro (`--fix`), só então edite manualmente; nunca o inverso.
- Mantenha `.editorconfig` e a config de lint sincronizados (mesmas regras estruturais).
- Ao gerar código em qualquer fase spec-driven, aplique o estilo **na origem** — re-lint depois é rede de segurança, não o processo.

---

## Level 3: Deep Dive Resources

### Arquivos do repositório (canônicos)

- Estilo já praticado (espelhos úteis): `src/index.ts`, `codegen.ts`, `src/apollo/schemaLoader.ts`, `src/models/*.ts`
- Alinhamento de editor: `.editorconfig` (raiz — indent 2, LF, newline final, sem trailing whitespace)
- Excluídos de lint (artefatos gerados): `dist/`, `src/apollo/schemas/resolvers.d.ts`

### External Documentation

- **Regras oficiais (fonte autoritativa — mantenha esta skill sincronizada)**: https://standardjs.com/rules
- **FAQ oficial** (how to disable rules, TypeScript support): https://standardjs.com/#faq / https://github.com/standard/standard
- **ts-standard (variante TS oficialmente mantida)**: https://github.com/standard/ts-standard
- **eslint-config-standard (ESLint direto)**: https://github.com/standard/eslint-config-standard
- **eslint-config-standard-with-typescript**: https://github.com/mightyiam/eslint-config-standard-with-typescript

### Bundled Resources

See `templates/` and `config/`:

- `templates/compliant-module.js` — módulo JS de scaffold com todas as regras centrais em ação (copie e adapte)
- `templates/lint-snippets.json` — scripts npm + `"standard".ignore` + config do `ts-standard` para o package.json
- `config/eslint.config.mjs` — ESLint flat config anotado (JS via eslint-config-standard + TS via @typescript-eslint), com ignores de artefatos gerados
