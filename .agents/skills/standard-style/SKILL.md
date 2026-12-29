---
name: standard-style
description: Mandatory JavaScript/TypeScript code style for this repo — JavaScript Standard Style (https://standardjs.com/rules) enforced by ESLint 9 with the official `eslint-config-standard` ruleset plus the `typescript-eslint` recommended layer (flat config in `eslint.config.mjs`). Applies to every .js/.jsx/.mjs/.cjs/.ts/.tsx file in every project phase (spec → plan → tasks → implementation), including AI-generated code. Use when writing, generating, refactoring or reviewing any JS/TS file, wiring lint scripts/configs, handling `eslint-disable` overrides, or arbitrating conflicts between Standard rules and the constitution.
---

# Standard Style — JavaScript/TypeScript (graphql-schema-to-mcp)

Esta skill define a **política de estilo de código obrigatória** deste repositório: toda implementação em JavaScript ou TypeScript DEVE seguir o **Standard Style**, conforme as regras oficiais documentadas em https://standardjs.com/rules. A conformidade é verificada por **ESLint 9 + flat config** (`eslint.config.mjs` na raiz do repo, ruleset oficial `eslint-config-standard` + camada `typescript-eslint`) — nenhum arquivo pode ser aceito em code review se `npm run lint` reportar erros.

> O repositório **já segue este estilo de forma natural** (sem ponto e vírgula, aspas simples, indentação de 2 espaços, camelCase). Esta skill transforma a prática em **política explícita**: escopo, enforcement, overrides justificados e arbitragem com a constitution. As convenções de domínio GraphQL/MCP continuam cobertas pelos artefatos do spec-driven (constitution, specs); esta é a camada transversal de estilo.

## Level 1: Quick Reference (~800 tokens)

### Escopo de aplicação

| Tipo de arquivo | Ferramenta de verificação | Comando |
|---|---|---|
| `.js`, `.jsx`, `.mjs`, `.cjs` (raiz + `src/`) | ESLint 9 — ruleset oficial `eslint-config-standard` (flat config) | `npm run lint` (`eslint src`) |
| `.ts`, `.tsx` (+ JS no mesmo gate) | ESLint 9 — mesmo ruleset + parser/regras `typescript-eslint` (recommended) | `npm run lint` |

O gate cobre **uma única ferramenta** para toda a árvore: a flat config do repo (`eslint.config.mjs`) reaproveita as 161 regras do Standard como estão (o pacote `eslint-config-standard` exporta no formato legado eslintrc — a config do repo faz a tradução para flat) e adiciona a camada TypeScript via `typescript-eslint`. Os CLIs `standard`/`ts-standard` **não** são mais usados neste repo (removidos das devDependencies na migração).

**Fases do projeto**: todo código produzido em **spec → plan → tasks → implementação** deve ser aderente às regras, **sem exceções implícitas** — incluindo código gerado por IA e código escrito manualmente.

### Regras de ouro (golden rules)

1. **Toda** implementação JS/TS no repositório segue o Standard Style — sem exceções implícitas.
2. **Critério de aceite**: `npm run lint` deve reportar **zero erros**. Esse é o gate obrigatório de code review.
3. Regra do Standard em conflito com decisão registrada na **constitution** → a constitution prevalece; o desvio é **explicitamente justificado** na constitution ou nos planos e **documentado na seção de notas da task correspondente**.
4. Override de linter (`eslint-disable` / regra remaneada na flat config) exige **comentário explicando o motivo** (referência à constitution/task) — nunca disable sem justificativa.
5. Prefira `npm run lint:fix` a desabilitar qualquer regra; correção automática antes de review.

### Cheat sheet — regras oficiais mais comuns (✓ ok / ✗ avoid)

| Regra | ✓ | ✗ |
|---|---|---|
| Ponto e vírgula (nunca) | `console.log('hi')` | `console.log('hi');` |
| Aspas simples (exceto p/ escapar; template só c/ interpolação) | `'hello'` | `"hello"`, `` `hello` `` |
| Indentação 2 espaços, sem tabs/whitespace de fim de linha, arquivo termina em newline | — | tabs, linhas em branco múltiplas |
| Igualdade estrita (`x == null` é a única exceção) | `name === 'John'` | `name == 'John'` |
| Espaço após keywords / antes de parênteses de função / dentro de blocos | `} else {` | `}else{` |
| Funções **nunca** em linha única — corpo sempre expandido (**convenção do repo**, além do Standard) | assinatura fecha em `{`, corpo e `}` em linhas próprias | `function foo () { return true }` |
| `if`/blocos de controle **nunca** em linha única — sempre chaves + corpo expandido (**convenção do repo**) | condição fecha em `{`, statements e `}` em linhas próprias | `if (err) return undefined`, `if (x) { y() }` |
| camelCase em variáveis/funções; construtores com inicial maiúscula | `myFunction`, `new Animal()` | `my_function`, `new animal()` |
| Sem commas trailing, vírgula no fim da linha | `{ a: 1 }` | `{ a: 1, }` |
| Operadores infix spacing | `'a' + b` | `'a'+b` |
| Ternário multi-linha: condição **permanece na linha do anchor**, `?`/`:` no **início** de cada linha de ramo (**convenção do repo**; enforcement automático via override `'?'/':' → before` da regra `operator-linebreak`) | `const m = kind\n  ? 'a'\n  : 'b'` | `const m =\n  kind ?\n    'a' :\n    'b'`, `const m = kind ?\n  'a' :\n  'b'` (forma trailing/recuada — o lint reprova e o `lint:fix` converte) |
| Sem `eval`/implied eval/`new Function`/`debugger`; só `throw new Error(...)` | `use [prop]`, `throw new Error('x')` | `eval()`, `throw 'x'` |
| Uma declaração por statement (`one-var`); sem reassign de `const`; sem init `= undefined` | — | `let a = 1, b = 2` |
| Sem variáveis não usadas; sem código inalcançável; `switch` com `break` (ou `// fallthrough`) | — | unused vars, unreachable code |
| Classes derivadas chamam `super()` antes de `this`; sem membros duplicados | — | `extends` sem `super()` |

> **Convenção adicional do repo (não vem do Standard):** funções e blocos de controle (`if`/`else`, laços, `try`) **nunca** em linha única — a assinatura/condição termina em `{`, o corpo ocupa linhas próprias (um statement por linha) e `}` fecha o bloco; vale também para arrow functions com corpo de bloco. O Standard apenas exige o espaçamento (`foo ()`) e toleraria `function foo () { return true }` ou `if (err) throw err`; neste repo isso é ✗ — nem a regra `curly` do lint reprova esses casos (ela só exige chaves quando o corpo ocupa várias linhas), então a conferência é manual, no review. Ver [Example 5](./REFERENCE.md#example-5).

Lista completa e categorizada: **REFERENCE.md** (Exemplos 2–12, com trechos ✓/✗ das regras oficiais).

### Enforcement — comandos essenciais

```bash
npm run lint            # gate único: eslint src (zero erros = aprovado)
npm run lint:fix        # correção automática (prefira sempre a desabilitar regra)
npx eslint <arquivo>    # escopo pontual durante o desenvolvimento
npm test                # jest — o lint é camada complementar, não substitui testes
```

### Checklist essencial — antes de aceitar código (review/PR/merge)

- [ ] Todo arquivo tocado passa em `npm run lint`, sem erros
- [ ] Nenhuma função em linha única (`function foo () { return true }`) — corpo sempre expandido (convenção do repo; ver [Example 5](./REFERENCE.md#example-5))
- [ ] Nenhum `if`/bloco de controle em linha única (`if (err) return undefined`, `if (x) { y() }`) — sempre chaves + corpo expandido (convenção do repo; ver [Example 5](./REFERENCE.md#example-5))
- [ ] Nenhum ternário multi-linha fora do formato canônico (condição na linha do anchor; `?`/`:` no início dos ramos) — reprova via `operator-linebreak` na flat config e `lint:fix` converte (convenção do repo; ver [Example 12](./REFERENCE.md#example-12))
- [ ] Nenhum `eslint-disable` sem comentário com motivo + referência (constitution/task notes)
- [ ] Desvios do Standard (se existirem) estão justificados na constitution e documentados na seção de notas da task
- [ ] Novos arquivos seguem o template do repo: cabeçalho de licença (`Copyright (c) 2026-present, Bruno Carvalho de Araujo.`), camelCase, imports com `import type` para tipos
- [ ] Artefatos gerados (`dist/`, `dist-examples/`, `coverage/`, `junit.xml`) excluídos do lint via `ignores` da flat config — não são "corrigidos à mão"

### Naming quick reference (convenções do repo, compatíveis com o Standard)

| Item | Convenção | Exemplo real |
|---|---|---|
| Variáveis/funções/arquivos de módulo | camelCase (regra `camelcase` do Standard) | `schemaToMcp`, `apolloMcpPlugin` |
| Classes/constructores | PascalCase (`new-cap`) | `ErrorEnvelope` |
| Constantes exportadas (códigos de erro, env keys) | SCREAMING_SNAKE_case (convenção do repo; não regida pelo Standard) | `ERROR_CODES` |
| Imports de tipos | `import type { ... } from '...'` | `src/index.ts` |
| Objeto de config inline | chave, espaço, valor (`key: value`) — `key-spacing` | `{ port: 2650 }` |

---

## Level 2: Implementation Guide (~4500 tokens)

> **📚 Exemplos completos**: veja [REFERENCE.md](./REFERENCE.md) para os trechos ✓/✗ das regras oficiais, wiring de tooling e o fluxo de overrides justificados.

### 1. Escopo obrigatório por fase do projeto

A política cobre **todo o ciclo spec-driven** deste repo (`.specify/` + comandos `speckit.*`):

- **Spec/plan/tasks**: exemplos de código embutidos em artefatos (templates, prompts) já devem nascer aderentes — um snippet fora do estilo vira erro de lint no primeiro `npm run lint`, não uma exceção aceitável.
- **Implementação**: todo `.js/.jsx/.mjs/.cjs/.ts/.tsx` do repo é verificado; código gerado por IA tem a **mesma** aderência exigida de código manual.
- **Exclusões legítimas**: apenas artefatos **gerados** (`dist/`, `dist-examples/`, saída de build do jest) ficam fora do lint via `ignores` da flat config — não são editados à mão, logo não são "código do projeto" para fins de review.

*See [REFERENCE.md](./REFERENCE.md#example-13) for the ESLint setup and [Example 14](./REFERENCE.md#example-14) for commands and CI/review gates.*

### 2. Tooling de enforcement — ESLint 9 + flat config (`eslint.config.mjs`)

O gate é o **ESLint direto** com a flat config do repo (raiz: `eslint.config.mjs`):

- **Regras Standard**: o pacote `eslint-config-standard` (última série oficial, `^17`) exporta no formato legado eslintrc; a flat config do repo reaproveita suas 161 regras literalmente e traduz apenas `env`/`globals`/`plugins` para o formato flat — nada é remanejado.
- **Camada TypeScript**: parser + plugin oficiais `typescript-eslint` (`^8`, preset `recommended`, **sem** type-aware linting — estilo é a camada deste gate; tipos já são cobertos por `tsc`). Conflitos canônicos core↔TS seguem a mesma arbitragem do antigo ruleset: `no-unused-vars` → `@typescript-eslint/no-unused-vars`, `operator-linebreak: after` (com override `'?'/':' → before` — convenção do repo: ternário multi-linha com `?`/`:` à esquerda).
- **Overrides justificados na config**: a flat config pin'a `'no-void': ['error', { allowAsStatement: true }]` — restaura exatamente a opção que o gate anterior (`ts-standard`) usava; o comentário no arquivo documenta o motivo (fire-and-forget deliberado em `src/apollo/listener.ts`).
- **Peer deps**: `eslint-config-standard@17` declara peer `eslint ^8`; o conflito é resolvido via `.npmrc` com `legacy-peer-deps=true` + peers de runtime espelhados em `devDependencies` — installs ficam completos sem flag.

O build deste repo (`tsc`) já valida tipos; o lint adiciona a camada de **estilo**. Ambos são necessários: tipos ≠ estilo.

*See [REFERENCE.md](./REFERENCE.md#example-13) for the full setup.*

### 3. Wiring no package.json (scripts + deps)

Scripts reais do repo (snippet pronto em `templates/lint-snippets.json`):

```json
"lint": "eslint src",
"lint:fix": "eslint --fix src"
```

DevDependencies do gate: `eslint@^9`, `eslint-config-standard@^17`, `typescript-eslint@^8`, `globals`, e os plugins declarados pelo ruleset (`eslint-plugin-import`, `eslint-plugin-n`, `eslint-plugin-promise`). A ignores de artefatos gerados vive no primeiro bloco da flat config — não mais no campo `"standard"` do package.json (esse formato deixou de existir na migração).

*See [templates/lint-snippets.json](./templates/lint-snippets.json) for the complete snippet.*

### 4. Regras por categoria (cheat sheet detalhado → REFERENCE.md)

| Categoria | Regras principais | Onde ver |
|---|---|---|
| Strings/aspas | `quotes`, `no-template-curly-in-string`, escapes | [Example 2](./REFERENCE.md#example-2) |
| Semicolons/ASI | `semi` (never), gotcha de linha iniciando com `[` `(` `` ` `` `+` | [Example 3](./REFERENCE.md#example-3) |
| Espacamento | `indent`, `space-infix-ops`, `comma-spacing`, `key-spacing`, `block-spacing`, `brace-style`, `no-trailing-spaces`, `eol-last`, `padded-blocks`, `dot-location` | [Example 5](./REFERENCE.md#example-5) |
| Funções/declarações | `space-before-function-paren`, `camelcase`, `new-cap`, `func-call-spacing`, `handle-callback-err`, `no-inner-declarations`, `space-unary-ops`, `yield-star-spacing` | [Example 6](./REFERENCE.md#example-6) |
| Variáveis/escopo | `no-unused-vars` (TS: `@typescript-eslint/no-unused-vars`), `one-var`, `no-const-assign`, `no-redeclare`, `no-undef-init`, `no-shadow-restricted-names` | [Example 7](./REFERENCE.md#example-7) |
| Objetos/arrays | `comma-dangle` (never), `comma-style`, `object-property-newline`, `no-dupe-keys`, `no-sparse-arrays`, `rest-spread-spacing`, `accessor-pairs` | [Example 8](./REFERENCE.md#example-8) |
| Classes | `constructor-super`, `no-this-before-super`, `no-dupe-class-members`, `no-useless-constructor` | [Example 9](./REFERENCE.md#example-9) |
| Imports/exports | `import/no-duplicates`, `import/no-useless-rename` (+ convenção de ordem do repo) | [Example 10](./REFERENCE.md#example-10) |
| Segurança/correção | `no-eval`, `no-implied-eval`, `no-new-func`, `no-caller`, `no-proto`, `no-octal`, `no-debugger`, `no-with`, `throw` apenas `Error` | [Example 11](./REFERENCE.md#example-11) |
| Controle de fluxo | `curly`, `no-fallthrough` (+ `// fallthrough`), `operator-linebreak` (`after` no geral; override `'?'/':' → before` — ternário multi-linha com `?`/`:` à esquerda, convenção do repo), `no-unreachable`, `eqeqeq` | [Example 12](./REFERENCE.md#example-12) |

### 5. Overrides e arbitragem — constitution > Standard

Hierarquia oficial de decisão quando uma regra do Standard conflita com uma decisão registrada na **constitution** deste projeto:

1. **A constitution prevalece.** O desvio é explicitamente justificado na constitution (ou nos planos, quando a decisão nasce ali).
2. **Documente o desvio na seção de notas da task correspondente** — o que divergiu, por quê, e qual regra do Standard foi contornada.
3. **Override de linter exige comentário**: `eslint-disable` só é aceito com motivo explícito apontando para a justificativa:

```js
/* eslint-disable-next-line import/no-duplicates -- <motivo>: decisão registrada na constitution §X / task Y notas */
```

4. Nunca remapeie regras globais fora da flat config do repo sem decisão registrada — ajustes de ruleset devem viver em `eslint.config.mjs` com comentário justificando (como o pin de `no-void`).

*See [REFERENCE.md](./REFERENCE.md#example-15) for the override workflow with before/after.*

### 6. Diretivas de disable — nomes de regra corretos

Os disables devem usar os **nomes atuais** das regras. Na migração para ESLint 9 + `typescript-eslint` 8, alguns renomearam:

| Antes (gate antigo) | Agora (gate atual) |
|---|---|
| `@typescript-eslint/no-var-requires` | `@typescript-eslint/no-require-imports` |

Disable sem nome de regra válido vira erro (`definition`/`unused disable directive`) — rode `lint:fix` e confira o relatório. Escopo mínimo sempre: `eslint-disable-next-line` > `eslint-disable-line` > bloco no arquivo (este último só com decisão registrada).

### 7. Editores, agents e o fluxo spec-driven

- **Editor**: a extensão ESLint do VS Code + `eslint.config.mjs` da raiz dá feedback inline; format-on-save chama `npm run lint:fix`. O `.editorconfig` do repo já espelha as regras estruturais do Standard (2 espaços, LF, newline final, sem trailing whitespace) — mantenha os dois alinhados se mudar um.
- **Agentes de IA**: nas fases spec/plan/tasks e na geração de código, o agente deve tratar `npm run lint` como parte do "definition of done" junto com build/testes — estilo não é sugestão, é critério de aceite.

## Examples

### Basic Usage — novo módulo aderente

Copie `templates/compliant-module.js` (JS) como scaffold: cabeçalho de licença do repo, imports com aspas simples e `import type`, funções camelCase com espaço antes dos parênteses, objetos sem trailing commas, `===`. Para TS, espelhe o shape em qualquer arquivo de `src/` (ex.: `src/errors.ts`) e valide com `npm run lint`.

### Advanced Usage — violação encontrada no review

Dois caminhos, nesta ordem: (1) corrigir (`lint:fix` ou manual); (2) se a correção conflita com decisão da constitution, seguir o fluxo de arbitragem da seção 5 (justificar na constitution → registrar nas notas da task → `eslint-disable` comentado). Detalhes com exemplos em [REFERENCE.md](./REFERENCE.md#example-15).

### Integration Example

Pipeline completo do repo: escrever/gerar código → `npm run lint` (gate) → `npm run build` (tsc) → `npm test` (jest, cobertura 95%). O gate de review aceita o PR somente com lint limpo nos arquivos tocados; overrides comentados contam como aceitos **apenas** quando a justificativa na constitution/task existe.

See `templates/` and `config/` for complete working examples.

## Integration Points

This skill integrates with:

### Upstream Dependencies

- **Tools**: ESLint 9 (`eslint.config.mjs` flat config na raiz do repo), `eslint-config-standard@^17` (ruleset oficial traduzido para flat), `typescript-eslint@^8` (preset recommended), `globals`, plugins `eslint-plugin-import`/`n`/`promise`; `.npmrc` com `legacy-peer-deps=true` (peer conflict do ruleset v17)
- **Prerequisites**: `.editorconfig` já alinhado ao Standard; política de código do projeto (constitution) para arbitragem de conflitos

### Downstream Consumers

- **Code review/merge gate**: critério objetivo de aceite (`npm run lint` sem erros + overrides justificados)
- **Fluxo spec-driven** (`.specify/`, comandos `speckit.*`): templates e código gerado em todas as fases nascem aderentes
- **CI/pre-commit**: scripts `lint`/`lint:fix` do `package.json` (já wireados)

### Related Skills

- Skills vizinhas de domínio (spec-driven: constitution, specs, contracts) — combine com esta skill para o "definition of done" completo de qualquer mudança de código

### Common Integration Patterns

1. **Adoção/atualização do gate**: instalar as devDependencies da seção 2 → flat config na raiz → scripts `lint`/`lint:fix` (`templates/lint-snippets.json`) → `lint:fix` inicial → commit `chore` isolado
2. **Loop diário**: escrever código → `lint:fix` antes do build (estilo nunca bloqueia funcionalmente se corrigido automaticamente)
3. **Conflito com constitution**: justificar na constitution → registrar nas notas da task → override comentado (seção 5)

## Common Pitfalls

### Pitfall 1: Assumir que `standard`/`ts-standard` ainda são o gate

**Problem:** os CLIs `standard` e `ts-standard` foram **removidos** na migração; chamá-los agora falha (ou roda contra um binário obsoleto), dando falsa sensação de aprovação.
**Solution:** o gate é `npm run lint` (= `eslint src`) com a flat config do repo; para escopo pontual, `npx eslint <arquivo|glob>`.

### Pitfall 2: `eslint-disable` sem justificativa (ou com nome de regra obsoleto)

**Problem:** viola explicitamente esta política — disables viram ruído e escondem dívida; além disso, nomes renomeados (`no-var-requires` → `no-require-imports`) quebram o directive.
**Solution:** todo disable leva comentário com motivo + referência à constitution/task notes (seção 5 / [Example 15](./REFERENCE.md#example-15)) e usa o nome de regra atual da seção 6. Desabilite o menor escopo possível (`eslint-disable-next-line`, não file-wide).

### Pitfall 3: Gotcha de ASI — linha iniciando com `[`, `(`, backtick ou operadores binários

**Problem:** semicolons ausentes + linha que começa com `` ` ``/`[`/`(`/`+` quebram o parse (ex.: template literal no início de linha vira continuação da anterior).
**Solution:** prefira **reestruturar** o código ( atribua a um intermediário) em vez de prefixar `;`; se inevitável, siga o padrão oficial (`;(function () {...}())`). Nunca desligue a regra `no-unexpected-multiline`.

### Pitfall 4: Trailing commas e aspas duplas vindos de hábitos/AI defaults

**Problem:** muitos geradores de código e configs de outros projetos emitem `";"`/`"..."`/trailing commas — o padrão aqui é o oposto.
**Solution:** rode `lint:fix` antes do review; trate erro de estilo como bug de build, não como sugestão.

### Pitfall 5: Lintar artefatos gerados

**Problem:** `dist/`, `dist-examples/`, `coverage/` e `junit.xml` não são editáveis à mão; "corrigi-los" seria perdido no próximo build.
**Solution:** já estão no bloco `ignores` da flat config do repo — não os remova de lá sem decisão registrada.

### Pitfall 6: Desviar da regra sem registrar a decisão

**Problem:** conflito silencioso com a constitution gera inconsistência entre arquivos e review arbitrário.
**Solution:** a hierarquia é **constitution > Standard**: justifique na constitution, documente nas notas da task, então aplique o override comentado (seção 5).

### Other pitfalls (resumo)

- Remapear regras globais fora de `eslint.config.mjs` para contornar um conflito pontual — use o fluxo de arbitragem.
- Descrever a política só no chat/review: ela vive nesta skill + constitution; mantenha as referências sincronizadas.
- Esquecer que `handle-callback-err` exige tratar o parâmetro `err` (ex.: callback de leitura/IO) — não suprima com disable sem registro.
- Apagar o `.npmrc` (`legacy-peer-deps=true`) sem reresolver o peer `eslint ^8` do `eslint-config-standard@17` — installs voltam a quebrar.

**Best Practices:**

- Trate `npm run lint` como parte do definition of done, junto com build e testes.
- Corrija automaticamente primeiro (`lint:fix`), só então edite manualmente; nunca o inverso.
- Mantenha `.editorconfig` e a flat config sincronizados (mesmas regras estruturais).
- Ao gerar código em qualquer fase spec-driven, aplique o estilo **na origem** — re-lint depois é rede de segurança, não o processo.

---

## Level 3: Deep Dive Resources

### Arquivos do repositório (canônicos)

- Estilo já praticado (espelhos úteis): `src/index.ts`, `src/errors.ts`, `src/schema-to-mcp.ts`, `src/apollo/options.ts`
- Config de lint: `eslint.config.mjs` (raiz), `.npmrc`, scripts em `package.json`
- Alinhamento de editor: `.editorconfig` (raiz — indent 2, LF, newline final, sem trailing whitespace)
- Excluídos de lint (artefatos gerados): `dist/`, `dist-examples/`, `coverage/`, `junit.xml`

### External Documentation

- **Regras oficiais (fonte autoritativa — mantenha esta skill sincronizada)**: https://standardjs.com/rules
- **FAQ oficial** (how to disable rules, TypeScript support): https://standardjs.com/#faq / https://github.com/standard/standard
- **eslint-config-standard (ruleset oficial usado pela flat config do repo)**: https://github.com/standard/eslint-config-standard
- **typescript-eslint (camada TS)**: https://typescript-eslint.io/

### Bundled Resources

See `templates/` and `config/`:

- `templates/compliant-module.js` — módulo JS de scaffold com todas as regras centrais em ação (copie e adapte)
- `templates/lint-snippets.json` — scripts npm + lista de devDependencies do gate para o package.json
- `config/eslint.config.mjs` — flat config anotada espelhando a do repo (regras Standard traduzidas + camada typescript-eslint + overrides justificados), com ignores de artefatos gerados