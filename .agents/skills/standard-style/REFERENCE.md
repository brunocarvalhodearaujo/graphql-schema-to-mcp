# Standard Style (recipe-server) — Reference Implementation

Este documento contém as **regras oficiais do Standard** (https://standardjs.com/rules) em forma de cheat sheet executável: cada exemplo traz o par ✓/✗ da documentação oficial e, quando existirem equivalentes reais no repositório, trechos fiéis de `src/index.ts`, `codegen.ts` e afins. A política de aplicação (escopo, gates, arbitragem com a constitution) está no SKILL.md — aqui está só o material de consulta e cópia.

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
- [Example 13](#example-13) — TypeScript: ts-standard e ESLint oficial
- [Example 14](#example-14) — Comandos, auto-fix e gates de CI/review
- [Example 15](#example-15) — Overrides justificados (eslint-disable + arbitragem)
- [Example 16](#example-16) — Editor, .editorconfig e alinhamento

---

## Code Examples

### Example 1

**Arquivo canônico do repo já aderente** — `src/apollo/schemaLoader.ts` (trecho real; cada detalhe deste formato é regra do Standard):

```typescript
import { mergeSchemas } from '@graphql-tools/schema'
import { DocumentNode, GraphQLSchema, printSchema } from 'graphql'
import * as directives from './directives'
import { GraphQLContext } from './helpers'
import * as schemas from './schemas'
import { Resolvers } from './schemas/resolvers'

export const directivesTypeDefs: DocumentNode[] = Object.values(directives)
  .map(item => item.typeDefs)

export const directiveTransformers: ((schema: GraphQLSchema) => GraphQLSchema)[] = Object.values(directives)
  .map(item => item.directiveTransformer)

export const schema: GraphQLSchema = mergeSchemas({ typeDefs, resolvers })

export const sdl: string = printSchema(schema)
```

O que este arquivo demonstra sem nenhum ajuste: aspas simples em imports (`quotes`), zero ponto e vírgula (`semi: never`), 2 espaços de indentação (`indent`), arrow function com `item => ...` (espaços corretos em `space-infix-ops`/`arrow-spacing` implícito), uma declaração por statement (`one-var`), chaves de bloco na mesma linha (`brace-style`). **Use este arquivo como espelho visual** ao escrever qualquer módulo novo — e valide com `npx standard <arquivo>` / `npx ts-standard <arquivo>`.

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
if (name === 'John') { /* ... */ }   // ✓ ok
if (name == 'John') { /* ... */ }    // ✗ avoid (única exceção: x == null p/ "null ou undefined")
if (x !== null) { /* ... */ }        // ✓ ok

var message = 'hello, ' + name + '!' // ✓ ok — operadores infix com espaço
var x = 2                            // ✓ ok
var y=2                              // ✗ avoid
```

Espelho real no repo (`src/apollo/index.ts`): o `formatError` compara ambiente com `===`:

```typescript
if (process.env.NODE_ENV === 'production' && /^(update|insert|delete|select)/i.test(error.message)) {
  return new GraphQLError('Falha ao executar a operação, contacte o serviço de suporte')
}
```

### Example 5

**Indentação, blocos e whitespace** — regras: `indent` (2), `brace-style`, `block-spacing`, `space-before-blocks`, `padded-blocks`, `no-trailing-spaces`, `eol-last`, `no-multiple-empty-lines`, `comma-style`, `key-spacing`, `dot-location`, `no-mixed-spaces-and-tabs`.

```js
if (condition) {           // ✓ espaço antes do bloco; } else { na mesma linha
  // ...
} else {                   // ✗ "else" em linha própria é avoid
  // ...
}

function foo () { return true }    // ✓ espaço dentro de bloco de linha única
function foo () {return true}      // ✗ avoid

var obj = {                 // vírgula no fim da linha, nunca trailing comma no último item
  foo: 'foo',               // "key: value" com espaços corretos (key-spacing)
  bar: 'bar'                // ✓ sem vírgula após o último member (comma-dangle: never)
}

console.log('x')            // arquivo termina em newline (eol-last)
// sem múltiplas linhas em branco seguidas (no-multiple-empty-lines)
// dot-location: `console\n  .log()` é ✓; `console.\n  log()` é ✗
```

### Example 6

**Funções e declarações** — regras: `space-before-function-paren`, `camelcase`, `new-cap`, `func-call-spacing`, `handle-callback-err`, `no-inner-declarations`, `space-unary-ops`, `yield-star-spacing`.

```js
function name (arg) { /* ... */ }      // ✓ espaço antes dos parênteses
function name(arg) { /* ... */ }       // ✗ avoid
run(function () { /* ... */ })         // ✓ anônimas também levam espaço

console.log('x')                       // ✓ sem espaço entre identificador e chamada
console.log ('x')                      // ✗ avoid

function myFunction () {}              // ✓ camelCase
function my_function () {}             // ✗ avoid

var dog = new Animal()                 // ✓ construtor com inicial maiúscula + parênteses
var dog2 = new animal                  // ✗ avoid (new-cap e new-parens)

run(function (err) {                   // handle-callback-err: SEMPRE tratar o err
  if (err) throw err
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

// resultado nunca usado? O linter aponta (no-unused-vars); no build, tsc com noUnusedLocals também.
function myFunction () {
  var result = something()     // ✗ avoid
}
```

Espelho real: o `tsconfig.json` do repo já liga `noUnusedLocals: true` — a mesma intenção de `no-unused-vars`, em camada de tipos.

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

Espelho real do repo: modelos Knex (`src/models/*.ts`) estendem a classe base `Model` e mantêm uma API fina — siga esse shape ao criar entidades novas.

### Example 10

**Imports e exports** — regras: `no-duplicate-imports`, `no-useless-rename`. Convenção do repo (além do Standard): imports de libs externas primeiro, depois caminhos relativos; tipos sempre via `import type`; registro de módulos GraphQL mantido em ordem alfabética (`src/apollo/schemas/index.ts`).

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
setTimeout(function () { /* ... */ })         // ✓ em vez de setTimeout("alert('hi')") (no-implied-eval)
// var sum = new Function('a', 'b', 'return a + b')   ✗ avoid (no-new-func)

foo(n - 1)                                    // ✓ recursão nomeada — não arguments.callee/caller
const proto = Object.getPrototypeOf(obj)      // ✓ em vez de obj.__proto__ (no-proto)

const decimal = 34                            // ✓ sem octal literals (042 ✗, no-octal)
// const copyright = 'Copyright \251'         ✗ avoid — no-octal-escape

throw new Error('falha')                      // ✓ só objetos Error (no-throw-literal); throw 'x' ✗
```

Espelho real (`src/apollo/dataSources.ts`): fail-fast de env var sempre com `throw new Error(...)`:

```typescript
if (!process.env.GRAPHQL_SUBSCRIPTION_REDIS_CONNECTION) {
  throw new Error('GRAPQL_SUBSCRIPTION_REDIS_CONNECTION environment variable is required when using Redis PubSub driver')
}
```

### Example 12

**Controle de fluxo, loops e ternários** — regras: `curly`, `no-fallthrough` (+ comentário `// fallthrough` permitido), `operator-linebreak` (ternário multi-linha com `?`/`:` no início de linha), `no-unreachable`, `no-unsafe-finally`, `no-unsafe-negation`, `no-loop-func`, `one-var`.

```js
if (options.quiet !== true) {                 // multilinha ⇒ sempre chaves (curly)
  console.log('done')
}

switch (filter) {
  case 1:
    doSomething()
    break                                     // ✓ fallthrough exige break ou "// fallthrough" comentado
  case 2:
    doSomethingElse()
}

var location = env.development
  ? 'localhost'
  : 'www.api.com'                             // ✓ ? e : no início das linhas (operator-linebreak)

while ((m = text.match(expr))) {              // ✓ atribuição condicional entre parênteses extras (no-cond-assign)
  // ...
}

if (!(key in obj)) { /* ... */ }              // ✓ em vez de !key in obj (no-unsafe-negation)
```

`no-unreachable`: nada após `return`/`throw`/`continue`/`break`; `no-unsafe-finally`: sem controle de fluxo em `finally`. Para comparar valores possivelmente `NaN`, use `Number.isNaN(x)` — a regra `use-isnan` bloqueia `x === NaN` e comparação com string inválida falha no `valid-typeof`.

### Example 13

**TypeScript: ts-standard e ESLint oficial.** O `standard` não parseia `.ts/.tsx`; o caminho oficialmente mantido é o **ts-standard** (mesmo engine + regras TS do `@typescript-eslint`), usando o projeto do `tsconfig.json`:

```bash
npm install --save-dev standard ts-standard
npx ts-standard            # linta .ts/.tsx (+ JS) conforme ./tsconfig.json ou tsconfig.eslint.json
npx ts-standard --fix      # correção automática
```

Config via package.json (snippet pronto em `templates/lint-snippets.json`):

```json
{
  "ts-standard": {
    "project": "./tsconfig.json"
  }
}
```

Alternativa com controle fino — ESLint direto + flat config (template anotado completo em `config/eslint.config.mjs`): pacotes `eslint`, `eslint-config-standard`, `@typescript-eslint/parser`, `@typescript-eslint/eslint-plugin`; a config aponta o parser TS para `**/*.ts(x)` e aplica as regras do Standard ao resto. Use quando precisar de ignores/configs específicos (ex.: excluir `src/apollo/schemas/resolvers.d.ts`).

Diferença importante: `ts-standard`/`eslint-config-standard-with-typescript` adicionam regras TS específicas (`@typescript-eslint`) sobre o mesmo conjunto de estilo — é superset, não substituto do gate de JS. Rode os dois (o script `lint` deste repo já faz isso).

### Example 14

**Comandos, auto-fix e gates.** Superfície oficial do CLI:

```bash
npx standard                      # tudo que o padrão cobre (**/*.js, **/*.jsx — mjs/cjs via parser)
npx standard "src/**/*.mjs"       # globs entre aspas (o shell não expande)
npx standard --fix                # auto-fix — SEMPRE a primeira tentativa diante de erro de estilo
npx ts-standard                   # variante TS (ver Example 13)
npx eslint .                      # via config/eslint.config.mjs (alternativa unificada)
```

Ignores: `node_modules`, pastas ocultas e minificados já são ignorados por padrão; para artefatos gerados do repo, use `"standard": { "ignore": [...] }` no package.json ou o `ignores` da flat config — **não** comente/edite arquivos gerados à mão.

Gates de integração (exemplos oficiais/consagrados):

```json
// package.json — snippet em templates/lint-snippets.json
{
  "scripts": {
    "lint": "standard && ts-standard",
    "lint:fix": "standard --fix && ts-standard --fix"
  }
}
```

```yaml
# pre-commit (hook oficial mirrors-eslint do Standard)
- repo: https://github.com/pre-commit/mirrors-eslint
  rev: master
  hooks:
    - id: eslint
      files: \.[jt]sx?$
      types: [file]
      additional_dependencies:
        - eslint@latest
        - eslint-config-standard@latest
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

Regra de prática do repo: `eslint-disable-next-line` (escopo mínimo) > `eslint-disable-line` > bloco `/* eslint-disable ... */` no arquivo — este último só com decisão registrada. O lint continua reportando desabilidades não justificadas para review (`reportUnusedDisableDirectives`).

Fluxo completo quando o reviewer encontra um erro de estilo:

1. Tentar `lint:fix` (auto-correção) — resolve a maioria.
2. Se o fix manual conflita com decisão da constitution → **pare**: justifique na constitution/planos, registre nas notas da task e só então adicione o disable comentado.
3. Nunca remapeie regras globais (`standard-eject`, configs custom próprias) para contornar um caso pontual — isso descaracteriza a política.

### Example 16

**Editor, .editorconfig e alinhamento.** O `.editorconfig` da raiz já espelha as regras estruturais do Standard:

| Chave (.editorconfig) | Valor | Regra equivalente no Standard |
|---|---|---|
| `indent_style = space`, `indent_size = 2` | — | `indent` (2 espaços, sem tabs) |
| `end_of_line = lf` | — | consistência de linha (evita CRLF mixado) |
| `insert_final_newline = true` | — | `eol-last` |
| `trim_trailing_whitespace = true` | — | `no-trailing-spaces` |

Para feedback inline no editor: extensão ESLint do VS Code apontando para a flat config de `config/eslint.config.mjs` (ou, sem config custom, instalando `standard` local e usando o format-on-save da CLI). Em qualquer caso, o gate final continua sendo `npm run lint` — editor é conveniência, não autoridade.

---

## Additional Resources

See the main SKILL.md for the policy (escopo, gates de review, arbitragem constitution > Standard) and its Level 3 list of canonical files. The sibling skill `apollo-graphql` cobre as convenções de domínio GraphQL deste repositório — combine as duas para o definition of done completo de qualquer mudança de código.
