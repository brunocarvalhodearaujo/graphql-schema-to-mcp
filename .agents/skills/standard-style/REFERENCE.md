# Standard Style (graphql-schema-to-mcp) — Reference Implementation

Este documento contém as **regras oficiais do Standard** (https://standardjs.com/rules) em forma de cheat sheet executável: cada exemplo traz o par ✓/✗ da documentação oficial e, quando existirem equivalentes reais no repositório, trechos fiéis de `src/index.ts`, `src/errors.ts` e afins. A política de aplicação (escopo, gates, arbitragem com a constitution) está no SKILL.md — aqui está só o material de consulta e cópia. O enforcement deste repo é **ESLint 9 + flat config** (`eslint.config.mjs` na raiz, ruleset `eslint-config-standard` + camada `typescript-eslint`) — ver [Example 13](#example-13).

## Table of Contents

- [Example 1](#example-1) — Arquivo canônico do repo já aderente (espelho)
- [Example 2](#example-2) — Strings e aspas
- [Example 3](#example-3) — Semicolons e o gotcha de ASI
- [Example 4](#example-4) — Igualdade estrita e operadores
- [Example 5](#example-5) — Indentação, blocos e whitespace
- [Example 6](#example-6) — Funções e declarações
- [Example 7](#example-7) — Variáveis e escopo
- [Example 8](#example-8) — Objetos e arrays
- [Example 9](#example-9) — Classes e herança
- [Example 10](#example-10) — Imports e exports
- [Example 11](#example-11) — Segurança e correção (no-eval e família)
- [Example 12](#example-12) — Controle de fluxo, loops e ternários
- [Example 13](#example-13) — TypeScript: ESLint flat config (`typescript-eslint`)
- [Example 14](#example-14) — Comandos, auto-fix e gates de CI/review
- [Example 15](#example-15) — Overrides justificados (eslint-disable + arbitragem)
- [Example 16](#example-16) — Editor, .editorconfig e alinhamento

---

## Code Examples

### Example 1

**Arquivo canônico do repo já aderente** — `src/index.ts` (barrel público; trecho real, cada detalhe deste formato é regra do Standard):

```typescript
export { schemaToMcp } from './schema-to-mcp'
export type { SchemaToMcpOptions } from './schema-to-mcp'

/**
 * Integração opt-in com Apollo Server (feature 004 — contracts/apollo-plugin.md).
 */
export { apolloMcpPlugin } from './apollo/plugin'
export type { ApolloServerPluginLike } from './apollo/plugin'
export type { ApolloMcpPluginOptions } from './apollo/options'
```

O que este arquivo demonstra sem nenhum ajuste: aspas simples em imports (`quotes`), zero ponto e vírgula (`semi: never`), 2 espaços de indentação (`indent`), tipos exportados via `import type`/`export type` (convenção do repo), uma declaração por statement (`one-var`), chaves de bloco na mesma linha (`brace-style`). **Use este arquivo como espelho visual** ao escrever qualquer módulo novo — e valide com `npm run lint` (ou `npx eslint <arquivo>` para escopo pontual).

### Example 2

**Strings e aspas** — regras: `quotes` (single), `no-template-curly-in-string`, uso de template apenas quando há interpolação ou escape necessário.

```js
console.log('hello there')          // ✓ ok
console.log("hello there")          // ✗ avoid
console.log(`hello there`)          // ✗ avoid

$("<div class='box'>")              // ✓ ok (aspas duplas p/ evitar escapar as simples)
console.log(`hello ${name}`)        // ✓ ok (template literal c/ interpolação)

const message = 'Hello ${name}'     // ✗ avoid — placeholder sem interpolação
```

Regra prática do repo: string comum sempre em `'...'`; `` `...` `` somente com `${}`; aspas duplas só quando evitam escapar apóstrofos/aspas internas.

### Example 3

**Semicolons e o gotcha de ASI** — regra: `semi: never`. O único caso em que um `;` inicial é obrigatório é linha começando com `(`, `[`, backtick ou operadores binários (`+`, `*`, `/`, `-`, `,`, `.`) — cenário que, na prática, indica código "muito esperto".

```js
// ✓ ok (padrão oficial)
;(function () {
  window.alert('ok')
}())

// ✗ avoid
(function () {
  window.alert('ok')
}())
```

Preferência oficial (e do repo): **reestruturar** em vez de prefixar `;`:

```js
var nums = [1, 2, 3]
nums.forEach(bar)        // ✓ em vez de ;[1, 2, 3].forEach(bar)
```

Nota: a regra `no-unexpected-multiline` existe exatamente para capturar esse caso — **nunca** a desabilite. Se o linter apontar "expressão inesperada", mova o statement para uma variável intermediária.

### Example 4

**Igualdade estrita e operadores** — regras: `eqeqeq`, `space-infix-ops`, `no-useless-call` (uso direto), comparação yoda (`yoda`).

```js
if (name === 'John') {                 // ✓ ok — corpo sempre expandido (convenção do repo)
  // ...
}

if (name == 'John') {                  // ✗ avoid (única exceção: x == null p/ "null ou undefined")
  // ...
}

if (x !== null) {                      // ✓ ok
  // ...
}

var message = 'hello, ' + name + '!' // ✓ ok — operadores infix com espaço
var x = 2                            // ✓ ok
var y=2                              // ✗ avoid
```

Espelho real no repo (`src/errors.ts`): o formatter compara tipos com `===`:

```typescript
const field = err.details?.field
if (typeof field === 'string' && field.length > 0) {
  return `${base} | field=${oneLine(field)}`
}
return base
```

### Example 5

**Indentação, blocos e whitespace** — regras: `indent` (2), `brace-style`, `block-spacing`, `space-before-blocks`, `padded-blocks`, `no-trailing-spaces`, `eol-last`, `no-multiple-empty-lines`, `comma-style`, `key-spacing`, `dot-location`, `no-mixed-spaces-and-tabs`.

```js
if (condition) {           // ✓ espaço antes do bloco; } else { na mesma linha
  // ...
} else {                   // ✗ "else" em linha própria é avoid
  // ...
}

// Convenção do repo (além do Standard): funções nunca em linha única —
// o corpo é sempre expandido, um statement por linha.
function foo () {                  // ✓ assinatura + chaves corretas; corpo multilinha
  return true
}

function foo2 () { return true }   // ✗ avoid — corpo em linha única (proibido no repo)

// Mesma convenção para blocos de controle: `if`/`else` nunca em linha única —
// a condição fecha em `{`, o corpo ocupa linhas próprias, `}` fecha o bloco.
if (!(error instanceof Error)) {   // ✓ sempre chaves + corpo expandido
  return undefined
}

if (err) throw err                 // ✗ avoid — if sem corpo expandido
// if (x) { y() }                  // ✗ avoid — bloco em linha única também é proibido

var obj = {                 // vírgula no fim da linha, nunca trailing comma no último item
  foo: 'foo',               // "key: value" com espaços corretos (key-spacing)
  bar: 'bar'                // ✓ sem vírgula após o último member (comma-dangle: never)
}

console.log('x')            // arquivo termina em newline (eol-last)
// sem múltiplas linhas em branco seguidas (no-multiple-empty-lines)
// dot-location: `console\n  .log()` é ✓; `console.\n  log()` é ✗
```

**Observação sobre a flat config do repo (`eslint.config.mjs`, raiz)** — o bloco TypeScript reafina `'brace-style': ['error']` (sem opções extras): mantém o comportamento default do core, já que as regras do Standard vêm literalmente de `standard.rules`. Qualquer override adicional de regra deve viver nesse arquivo **com comentário justificando** (política: SKILL.md §5) — como já faz o pin `'no-void': ['error', { allowAsStatement: true }]`, que restaura a opção exata do gate anterior (`ts-standard`).

### Example 6

**Funções e declarações** — regras: `space-before-function-paren`, `camelcase`, `new-cap`, `func-call-spacing`, `handle-callback-err`, `no-inner-declarations`, `space-unary-ops`, `yield-star-spacing`.

```js
function name (arg) {                  // ✓ espaço antes dos parênteses (nunca `name(arg)`)
  return arg                           // — e corpo sempre expandido; no repo, funções nunca em linha única
}

run(function () {                      // ✓ anônimas também levam espaço antes do parêntese
  window.alert('ok')
})

console.log('x')                       // ✓ sem espaço entre identificador e chamada
console.log ('x')                      // ✗ avoid

function myFunction () {}              // ✓ camelCase
function my_function () {}             // ✗ avoid

var dog = new Animal()                 // ✓ construtor com inicial maiúscula + parênteses
var dog2 = new animal                  // ✗ avoid (new-cap e new-parens)

run(function (err) {                   // handle-callback-err: SEMPRE tratar o err
  if (err) {                           // corpo sempre expandido (convenção do repo)
    throw err
  }
  window.alert('done')
})

typeof !admin                          // ✗ avoid — space-unary-ops exige espaço após o unário
typeof !admin2                         // ✓ ok

function * gen () {
  yield * other()                      // ✓ ok — yield* com espaços (yield-star-spacing)
}
```

Funções **não** declaradas dentro de blocos aninhados (`no-inner-declarations`): extraia para fora do `if`/bloco.

### Example 7

**Variáveis e escopo** — regras: `no-unused-vars`, `one-var`, `no-const-assign`, `no-redeclare`, `no-undef-init`, `no-shadow-restricted-names`, `camelcase`.

```js
var silent = true              // ✓ uma declaração por statement
var verbose = true
// var silent = true, verbose = true   ✗ avoid (one-var)

const score = 100              // não reatribua const (no-const-assign)
score = 125                    // ✗ avoid

let name                       // ✓ inicializar sem "= undefined" (no-undef-init)
name = 'value'

let undefinedValue = 'x'       // ✓ shadowing de "undefined" é proibido (no-shadow-restricted-names):
let undefined = 'value'        // ✗ avoid — renomeie

// resultado nunca usado? O linter aponta (no-unused-vars); em TS, o preset
// `typescript-eslint` recommended usa @typescript-eslint/no-unused-vars (args após uso).
function myFunction () {
  var result = something()     // ✗ avoid
}
```

Espelho real: a flat config do repo roteia `no-unused-vars` para `@typescript-eslint/no-unused-vars` nos arquivos `.ts/.tsx` com `varsIgnorePattern: '^_'` — a mesma intenção, com a regra canônica de TS.

### Example 8

**Objetos e arrays** — regras: `comma-dangle` (never trailing comma), `comma-style`, `object-property-newline`, `no-dupe-keys`, `no-sparse-arrays`, `no-array-constructor`, `no-useless-computed-key`, `rest-spread-spacing`, `accessor-pairs`.

```js
var obj = {
  message: 'hello'              // ✓ sem vírgula após o último member (comma-dangle: never)
}

var pair = [1, 2]               // ✓ vírgulas separando members; nenhuma no fim

var list = [1, 2, 3]            // ✓ literal, não new Array(1, 2, 3)
var sparse = ['apple',, 'x']    // ✗ avoid — no-sparse-arrays

const user = {
  name: 'Jane Doe',             // consistência de newlines entre properties (object-property-newline):
  age: 30                       // ou tudo em uma linha, ou uma property por linha — nunca misturar
}

const config = { ['name']: 'x' }   // ✗ avoid — no-useless-computed-key (chave estática)
const config2 = { name: 'x' }      // ✓

fn(...args)                      // ✓ sem espaço entre ... e a expressão (rest-spread-spacing)
```

`accessor-pairs`: definiram `set`, defina também o `get` correspondente.

### Example 9

**Classes e herança** — regras: `constructor-super`, `no-this-before-super`, `no-dupe-class-members`, `no-useless-constructor`, `no-class-assign`.

```js
class Dog extends Animal {
  constructor () {
    super()                    // ✓ derivadas chamam super() ANTES de any this (no-this-before-super)
    this.legs = 4
  }

  bark () {}                   // membros duplicados: no-dupe-class-members
}

class Car {
  constructor () {}            // ✗ avoid — no-useless-constructor (remova; o default existe)
}

Dog = 'Fido'                   // ✗ avoid — no-class-assign
```

### Example 10

**Imports e exports** — regras: `import/no-duplicates`, `import/no-useless-rename`. Convenção do repo (além do Standard): imports de libs externas primeiro, depois caminhos relativos; tipos sempre via `import type`/`export type` (ver `src/index.ts`).

```js
import { myFunc1, myFunc2 } from 'module'   // ✓ um import por módulo
// import { myFunc2 } from 'module'          ✗ avoid — segundo import do mesmo módulo

import { config } from './config'           // ✓ sem rename inútil (no-useless-rename)
// import { config as config } from './config'  ✗ avoid

import type { Audit, Resolvers } from '../resolvers'   // tipos → import type (convenção do repo)
```

O Standard **não** impõe ordem de imports (`import/order` fora das regras oficiais) — a ordenação acima é convenção de legibilidade do repo; o linter não reprova a ordem, mas mantenha-a.

### Example 11

**Segurança e correção** — regras: `no-eval`, `no-implied-eval`, `no-new-func`, `no-caller`, `no-proto`, `no-octal`, `no-octal-escape`, `no-debugger`, `no-with`, `no-extend-native`, `no-throw-literal`.

```js
var result = user[propName]                   // ✓ em vez de eval("user." + propName) (no-eval)
setTimeout(function () {               // ✓ corpo expandido; em vez de setTimeout("alert('hi')") (no-implied-eval)
  window.alert('ok')
})
// var sum = new Function('a', 'b', 'return a + b')   ✗ avoid (no-new-func)

foo(n - 1)                                    // ✓ recursão nomeada — não arguments.callee/caller
const proto = Object.getPrototypeOf(obj)      // ✓ em vez de obj.__proto__ (no-proto)

const decimal = 34                            // ✓ sem octal literals (042 ✗, no-octal)
// const copyright = 'Copyright \251'         ✗ avoid — no-octal-escape

throw new Error('falha')                      // ✓ só objetos Error (no-throw-literal); throw 'x' ✗
```

Espelho real (`src/errors.ts`): erro de desenvolvedor interno sempre com `throw new Error(...)` (message template string, sem ponto e vírgula):

```typescript
function assertErrorCode (code: unknown): asserts code is StructuredErrorCode {
  if (!ERROR_CODES.includes(code as StructuredErrorCode)) {
    throw new Error(`Código de erro desconhecido em createStructuredError: ${String(code)}`)
  }
}
```

### Example 12

**Controle de fluxo, loops e ternários** — regras: `curly`, `no-fallthrough` (+ comentário `// fallthrough` permitido), `operator-linebreak` (`after` no geral; a flat config do repo pin'a override `'?'/':' → before` — convenção do repo: ternário multi-linha com `?`/`:` no início dos ramos e condição na linha do anchor), `no-unreachable`, `no-unsafe-finally`, `no-unsafe-negation`, `no-loop-func`, `one-var`.

```js
if (options.quiet !== true) {                 // ✓ corpo expandido — no repo todo `if` usa chaves + multilinha
  console.log('done')
}

switch (filter) {
  case 1:
    doSomething()
    break                                     // ✓ fallthrough exige break ou "// fallthrough" comentado
  case 2:
    doSomethingElse()
}

var location = env.development            // ✓ condição permanece na linha do anchor
  ? 'localhost'                          // ✓ `?` e `:` no INÍCIO das linhas de ramo — convenção
  : 'www.api.com'                        //   do repo, enforcement via override '?'/':' → before

var other = kind ?                       // ✗ forma trailing (`?` após o operando) — o lint reprova
  'a' :                                  //   e `lint:fix` converte para a forma canônica acima
  'b'

while ((m = text.match(expr))) {              // ✓ atribuição condicional entre parênteses extras (no-cond-assign)
  // ...
}

if (!(key in obj)) {                    // ✓ em vez de !key in obj (no-unsafe-negation)
  // ...
}
```

`no-unreachable`: nada após `return`/`throw`/`continue`/`break`; `no-unsafe-finally`: sem controle de fluxo em `finally`. Para comparar valores possivelmente `NaN`, use `Number.isNaN(x)` — a regra `use-isnan` bloqueia `x === NaN` e comparação com string inválida falha no `valid-typeof`.

### Example 13

**TypeScript: ESLint direto + flat config.** O gate deste repo é **ESLint 9 com flat config na raiz** (`eslint.config.mjs`): o ruleset oficial `eslint-config-standard@^17` (exportado no formato legado eslintrc) é reaproveitado como está — as 161 regras são traduzidas apenas no que diz respeito a `env`/`globals`/`plugins` — e a camada TypeScript vem do preset `recommended` de `typescript-eslint@^8`, **sem** type-aware linting (estilo é a camada deste gate; tipos já são cobertos por `tsc`). Os CLIs `standard`/`ts-standard` foram removidos das devDependencies na migração.

```bash
npm run lint            # = eslint src — gate único, JS + TS
npm run lint:fix        # = eslint --fix src — correção automática
npx eslint <arquivo>    # escopo pontual
```

Estrutura da flat config do repo (template anotado espelhando em `config/eslint.config.mjs`): bloco de `ignores` para artefatos gerados (`dist/**`, `dist-examples/**`, `coverage/**`, `junit.xml`); bloco JS com `standard.rules` + plugins declarados pelo ruleset (`eslint-plugin-import`, `eslint-plugin-n`, `eslint-plugin-promise`) e globals node/browser; bloco TS com parser/regras `typescript-eslint` sobre o mesmo ruleset + arbitragem canônica core↔TS (`no-unused-vars` → `@typescript-eslint/no-unused-vars`, `operator-linebreak: after` com override `'?'/':' → before` — convenção do repo para ternários multi-linha) + pin justificado `'no-void': ['error', { allowAsStatement: true }]`; e globals do Jest para arquivos de teste.

Instalação (devDependencies do gate):

```bash
npm install -D eslint eslint-config-standard typescript-eslint globals \
  eslint-plugin-import eslint-plugin-n eslint-plugin-promise
# .npmrc: legacy-peer-deps=true — eslint-config-standard@17 declara peer `eslint ^8`;
# o conflito é só de metadados (regras funcionam sob ESLint 9) e os peers de runtime
# ficam espelhados em devDependencies para a árvore fechar sem flag.
```

Diferença importante em relação ao gate anterior: não há mais `eslint-config-standard-with-typescript` — a equivalência é montada à mão na flat config, com os mesmos overrides canônicos que o pacote fazia. Regras TS específicas vivem no preset `recommended` de `typescript-eslint`.

### Example 14

**Comandos, auto-fix e gates.** Superfície do gate atual:

```bash
npm run lint                      # eslint src — JS + TS (zero erros = aprovado)
npm run lint:fix                  # auto-fix — SEMPRE a primeira tentativa diante de erro de estilo
npx eslint src/index.ts           # arquivo único
npx eslint "src/**/*.spec.ts"     # globs entre aspas (o shell não expande)
```

Ignores: `node_modules` já é coberto por padrão; artefatos gerados do repo (`dist/`, `dist-examples/`, `coverage/`, `junit.xml`) ficam no bloco `ignores` da flat config — **não** comente/edite arquivos gerados à mão. O campo `"standard": { "ignore": [...] }` do package.json não existe mais (era do CLI `standard`).

Gate de integração (exemplos consagrados):

```json
// package.json — snippet em templates/lint-snippets.json
{
  "scripts": {
    "lint": "eslint src",
    "lint:fix": "eslint --fix src"
  }
}
```

```yaml
# pre-commit (hook oficial mirrors-eslint)
- repo: https://github.com/pre-commit/mirrors-eslint
  rev: master
  hooks:
    - id: eslint
      files: \.[jt]sx?$
      types: [file]
      additional_dependencies:
        - eslint@9
        - eslint-config-standard@17
        - typescript-eslint@8
```

CI (ou job de review): `npm run lint` como step obrigatório — PR com erros de estilo **não** é aceito. O critério humano permanece: override só existe quando justificado (Example 15).

### Example 15

**Overrides justificados — eslint-disable + arbitragem.** A política deste repo: regra do Standard em conflito com decisão registrada na **constitution** → a constitution prevalece; o desvio é documentado nas **notas da task**. Todo `eslint-disable` leva comentário de motivo, no menor escopo possível:

```js
// ✓ formato aceito (descrição após --):
const value = obj.some.prop                        // eslint-disable-line dot-location -- <motivo>: decisão constitution §X / task T notas

// ✗ nunca sem justificativa:
/* eslint-disable comma-dangle */
```

Regra de prática do repo: `eslint-disable-next-line` (escopo mínimo) > `eslint-disable-line` > bloco `/* eslint-disable ... */` no arquivo — este último só com decisão registrada. O lint continua reportando desabilidades não justificadas para review (`reportUnusedDisableDirectives`). **Atenção aos nomes de regra**: na migração para ESLint 9 + `typescript-eslint` 8, `@typescript-eslint/no-var-requires` virou `@typescript-eslint/no-require-imports` — disable com nome obsoleto vira erro de directive.

Fluxo completo quando o reviewer encontra um erro de estilo:

1. Tentar `lint:fix` (auto-correção) — resolve a maioria.
2. Se o fix manual conflita com decisão da constitution → **pare**: justifique na constitution/planos, registre nas notas da task e só então adicione o disable comentado.
3. Nunca remapeie regras globais na flat config do repo (`eslint.config.mjs`) para contornar um caso pontual sem decisão registrada — isso descaracteriza a política; ajustes de ruleset só com justificativa comentada no arquivo.

### Example 16

**Editor, .editorconfig e alinhamento.** O `.editorconfig` da raiz já espelha as regras estruturais do Standard:

| Chave (.editorconfig) | Valor | Regra equivalente no Standard |
|---|---|---|
| `indent_style = space`, `indent_size = 2` | — | `indent` (2 espaços, sem tabs) |
| `end_of_line = lf` | — | consistência de linha (evita CRLF mixado) |
| `insert_final_newline = true` | — | `eol-last` |
| `trim_trailing_whitespace = true` | — | `no-trailing-spaces` |

Para feedback inline no editor: extensão ESLint do VS Code apontando para a flat config da raiz (`eslint.config.mjs`). O gate final continua sendo `npm run lint` — editor é conveniência, não autoridade.

---

## Additional Resources

See the main SKILL.md for the policy (escopo, gates de review, arbitragem constitution > Standard) and its Level 3 list of canonical files. As convenções de domínio GraphQL/MCP deste repositório vivem nos artefatos do spec-driven (constitution em `.specify/memory/`, specs em `specs/`) — combine-os com esta skill para o definition of done completo de qualquer mudança de código.
