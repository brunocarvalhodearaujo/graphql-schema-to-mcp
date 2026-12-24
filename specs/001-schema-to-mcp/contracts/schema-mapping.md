# Contrato de Mapeamento: GraphQL → MCP

**Recurso**: `001-schema-to-mcp` | **Data**: 2026-12-24

Este documento é a **fonte de verdade determinística** do mapeamento schema→MCP exigida pelo Princípio I da constituição e pela FR-009. Toda ferramenta/resource registrado deve ser rastreável a uma regra aqui; qualquer saída que não possa ser explicada por esta tabela é bug.

Inspiração: regras do `graphql-2-json-schema` (charlypoly) adaptadas ao destino MCP — reimplementadas sobre a AST do `graphql` ^17, **sem** torná-lo dependência (D4 do research).

## 1. Tipos GraphQL ignorados

- Tipos/internais (`__schema`, `__type`) — nunca registrados (equivalente a `ignoreInternals: true` da referência).
- Escalares customizados não declarados no schema: mapeados como `z.unknown()` com descrição do nome (comportamento conservador; sem opção "both" de ID aqui — decisão própria documentada abaixo em §3).

## 2. Nomes e URIs (estáveis, normalizados)

| Elemento GraphQL | Nome MCP (tool/resource) | URI MCP |
|------------------|--------------------------|---------|
| Campo `Query.ping` | `query.ping` → normalizado: kebab-case do campo (`ping`) — prefixo fixo `query.` só quando o nome colidir | tool sem URI (invocação via callTool) |
| Campo `Mutation.createTodo` | mesmo padrão com prefixo implícito de mutation no description ("Mutation: …") | idem |
| Tipo objeto `Todo` | resource estático ou template conforme §6 | `graphql://types/todo` (overview) / `graphql://todos/{id}` (instância) |

Regras de normalização (determinísticas, em ordem):
1. Nome GraphQL → **kebab-case** (`createTodo` → `create-todo`).
2. Colisão após normalização (ou entre kinds diferentes de artefato): sufixo ordinal `-2`, `-3`, … na ordem estável de visitação do typeMap (ordem alfabética de nomes — garantida por ordenação explícita, nunca pela ordem de `Object.keys`).
3. Names são estáveis: qualquer mudança aqui é MAJOR (constituição).

## 3. Escalars → zod

| GraphQL | zod (v4) | Observações |
|---------|----------|-------------|
| `String` | `z.string()` | — |
| `Int`, `Float` | `z.number()` (`.int()` para Int) | JSON Schema resultante: number/integer |
| `Boolean` | `z.boolean()` | — |
| `ID` | `z.string()` | Referência escolhe `string` (não "both") — coerente com o default da referência e com clientes LLM; documentado como decisão própria |
| Custom scalar sem descrição mapeável | `z.unknown()` + description do schema | Conservador: não inventa validação |

## 4. Estruturas → zod (nulabilidade, listas, defaults)

Regra recursiva sobre o wrapper do tipo de argumento/campo (`GraphQLInputValue.type`):

| Estrutura GraphQL | zod |
|-------------------|-----|
| `T!` (non-null) | schema base sem `.nullish()` |
| `T` (nullable) | `.nullable()` |
| `[T]` / `[T!]` / `[T!]!` etc. | `z.array(<inner>)`, recursivo; lista nullable de elementos nullable → `z.array(z.X().nullable()).nullable()` (equivalente ao `nullableArrayItems: true` recomendado pela referência) |
| Enum GraphQL `Color` | `z.enum(['RED','GREEN'])`; valores com description na SDL preservam-se via `.describe(...)` no campo, não por valor (limitação zod v4 simples; registrado como nota de contrato) |
| Input object com defaults | cada campo com `defaultValue` → `.default(...)`; obrigatórios sem default → required no shape |
| Union/interface (em **argumento**) | validado como `z.unknown()` + description listando os concretos possíveis (`TodoUnion = Todo \| SimpleTodo`) — zod não expressa discriminação GraphQL nativamente; nunca inventar validação estrutural aqui (FR-005) |

**Defaults**: quando o argumento/input tem default na SDL, o zod usa `.default(value)` e a tool omite o argumento do documento executado quando não fornecido (comportamento idêntico ao GraphQL).

## 5. Campos de operação → tools

Para cada campo **não interno** de `Query` e `Mutation`:

1. Gera-se **uma tool MCP** via `registerTool(name, { title?, description? }, callback)`:
   - `description`: descrição da SDL do campo + prefixo de contexto quando a própria descrição é ausente (`"Query: ping"` / `"Mutation: createTodo"`);
   - shape zod dos argumentos conforme §4 (shape vazio ⇒ tool sem args, registrada no overload de zero argumentos);
2. Callback: valida via o próprio SDK (zod é aplicado antes do handler), constrói documento GraphQL `{ <field>(<args aliases>) { … } }` com **aliases de seleção estáveis** derivados dos nomes zod (evita colisão de campos homônimos), executa `graphql(schema, doc, rootValue)` localmente (D5) e retorna `content[]` com `JSON.stringify(result.data ?? result.errors)` como texto, mais a descrição do schema se disponível;
3. Erros: falha de validação → erro estruturado `INVALID_INPUT` (message inclui apenas nomes de campos — nunca valores reais de segredos); erro de execução GraphQL → `EXECUTION_ERROR` com mensagem segura dos erros GraphQL (`error.message` é seguro; stack nunca).

## 6. Tipos de objeto → resources/templates

Para cada tipo objeto não interno:

- **Resource estático** `graphql://types/<tipo>`: retorna JSON da estrutura do tipo (campos, tipos, descriptions) — catálogo navegável "types are discoverable".
- **Template** `graphql://<plural-ish-do-tipo>/{id}` criado **apenas quando** o tipo possui um campo com nome exatamente `id` de tipo `ID!` **e** existe campo de Query que retorna esse tipo aceitando único argumento obrigatório de tipo compatível com `ID` (heurística determinística e documentada; sem ele, só o resource estático é criado — FR-006 exige "quando fizer sentido").
  - O template usa `{ list: undefined }` a menos que uma query equivalente liste coleções (aí `list` retorna URIs enumeráveis da primeira página).
  - Callback de leitura: constrói `{ <queryField>(id: $id) { … campos selecionáveis do tipo … } }`, executa localmente e retorna o JSON do resultado; resource não encontrado → erro estruturado `EXECUTION_ERROR` seguro ("resource not found").

## 7. Enums/Unions/Interfaces como catálogo

- Cada `enum` e cada `union/interface` recebe um **entry descritivo** no catálogo (`resources/list` via template de overview ou metadados do resource estático §6): valores concretos para enums; implementações para unions/interfaces (resolve `getImplementations`/`getPossibleTypes`) — atende FR-005 sem gerar tools falsas.

## 8. Rastreabilidade (Princípio I)

Cada registro chama-se internamente com origem `{ graphQLTypeName, fieldName?, line? }`; a função de registro constrói um `MappingRegistry` (data-model §5) que permite responder: "de qual elemento do SDL saiu este resource?" e alimentar testes de contrato por regra acima.

## Tabela de decisões vs referência

| Decisão | Referência (`graphql-2-json-schema`) | Aqui |
|---------|--------------------------------------|------|
| Ignorar internals | `ignoreInternals: true` (default) | Idêntico |
| Itens de lista nullable | opção recomendada `true` | Sempre aplicável (zod não tem JSON Schema "anyOf null" — expressamos com `.nullable()`) |
| ID scalar | `string` \| `number` \| `both`, default string | Fixado em `string` (sem opção pública na v1) |
| Enum description por valor | `title` por item | Nota de contrato (§4) |
| Destino | JSON Schema draft-06 | MCP tools/resources + zod como validador |
