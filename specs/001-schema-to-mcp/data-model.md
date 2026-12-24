# Modelo de Dados (Fase 1): Bridge GraphQL → MCP

**Recurso**: `001-schema-to-mcp` | **Data**: 2026-12-24

A biblioteca é **stateless e sem persistência própria** (N/A para armazenamento). O "modelo de dados" aqui são as estruturas internas em memória que representam a conversão schema GraphQL → artefatos MCP, mais as regras de validação derivadas dos requisitos funcionais.

## Entidades

### 1. `SchemaSource` (entrada — leitura apenas)

Referência ao `GraphQLSchema` fornecido pelo consumidor; nada é mutado.

| Campo | Origem | Descrição |
|-------|--------|-----------|
| `schema` | argumento da função principal | Instância `GraphQLSchema`; fonte de verdade única (Princípio I da constituição) |
| `typeMap` | `schema.getTypeMap()` | Mapa de tipos nomeados percorrido na conversão |
| `queryType` / `mutationType` | campos do schema | Raiz das operações mapeadas para tools |

### 2. `TypeDescriptor` (saída intermediária — por tipo GraphQL)

Representa a decisão de conversão de cada tipo GraphQL descoberto no typeMap, ignorando internais (`__schema`, `__type` etc.).

| Campo | Tipo lógico | Regra / validação |
|-------|-------------|-------------------|
| `graphQLName` | string (inglês) | Nome do tipo na SDL; base determinística dos nomes MCP (D7 do research) |
| `kind` | enum: `SCALAR, ENUM, OBJECT, INTERFACE, UNION, INPUT_OBJECT, ARGUMENT` | Derivado de `Type.kind`; define a estratégia de conversão |
| `description` | string \| undefined | Preservada do schema (FR-003) |
| `zodShape` ou `resourceEntry` | um dos dois (discriminante) | Input types/campos de argumentos → shape zod; tipos de objeto com id → template de resource; demais → descritor documentado (D4/D7) |
| `implementsInterfaces` | string[] \| undefined | Só para `OBJECT`; usado na representação de unions/interfaces (FR-005) |

### 3. `ArgumentBinding` (saída intermediária — por argumento de campo/field)

| Campo | Tipo lógico | Regra / validação |
|-------|-------------|-------------------|
| `graphQLName` | string | Nome do argumento; chave do shape zod da tool (kebab-case estável — contrato [schema-mapping.md](./contracts/schema-mapping.md)) |
| `isRequired` | boolean | `argType.isNonNull()` → sem `.optional()` (FR-004) |
| `defaultValue` | unknown \| undefined | `ast.defaultValue` quando presente; vira `.default(...)` no zod e é documentado (FR-003) |
| `description` | string \| undefined | Preservada (FR-003) |
| `zodField` | ZodType (v4) | Resultado da conversão recursiva do tipo do argumento, incluindo listas/nulabilidade/enums/unions — regras no contrato de mapeamento |

### 4. `OperationEntry` (saída intermediária — por campo de Query/Mutation)

| Campo | Tipo lógico | Regra / validação |
|-------|-------------|-------------------|
| `operationKind` | enum: `QUERY, MUTATION` | Determina verbosidade da descrição registrada |
| `toolName` | string | Nome determinístico normalizado (regra do contrato); estável após publicação (constituição: renomear = MAJOR) |
| `description` | string \| undefined | Da SDL do campo (FR-003) |
| `argsShape` | `Record<string, ZodType>` ou vazio | Shape zod dos argumentos validados pela tool; obrigatórios vs opcionais preservados (FR-004) |
| `resourceTemplateUri` | string \| undefined | Quando o campo é "searchable by id" (`id: ID!` único), gera template `graphql://<collection>/{id}` com `list: undefined` se não enumerável (FR-006, D7) |

### 5. `MappingRegistry` (saída final — artefato auditável)

Registro de tudo que foi registrado no `McpServer`; insumo dos testes de contrato (Princípio III) e da documentação do mapeamento (FR-009).

| Campo | Tipo lógico | Regra / validação |
|-------|-------------|-------------------|
| `entries` | array de `{ kind: 'tool'\|'resource', name, uri\|template, description }` | Um registro por artefato MCP criado; duplicatas de nome resolvem com sufixo ordinal determinístico (contrato) |
| `byGraphQLOpName` | mapa nome GraphQL → nome MCP (inglês interno) | Permite rastrear qualquer saída MCP até o elemento do schema (Princípio I) |

### 6. `StructuredError` (saída — erros propagados)

Formato único de erro visível ao cliente MCP (FR-008; detalhado em [error-contract.md](./contracts/error-contract.md)).

| Campo | Tipo lógico | Regra / validação |
|-------|-------------|-------------------|
| `code` | enum interno: `INVALID_INPUT, SCHEMA_ERROR, EXECUTION_ERROR, REGISTRATION_CONFLICT` | Classifica a falha sem revelar detalhes internos |
| `message` | string legível | Sem stack trace, caminhos de arquivo, credenciais ou valores de segredos |
| `details?` | objeto simples opcional | Só informação segura para o cliente (ex.: nome do campo inválido) |

## Relacionamentos

```text
SchemaSource ──1:1──> typeMap ──1:N──> TypeDescriptor
TypeDescriptor(INPUT/ARGUMENTS) ──1:N──> ArgumentBinding ──N:1──> zod (gerado)
SchemaSource.query/mutation ──1:N──> OperationEntry ──1:1──> tool MCP registrada
OperationEntry.searchableById ──0..1──> ResourceTemplate URI
todos os artefatos criados ──────> MappingRegistry (auditável, derivável do schema)
falhas em runtime ──────────────> StructuredError (único formato ao cliente)
```

## Regras de validação agregadas

1. **Determinismo** — a partir do mesmo schema e mesmas opções, a saída é idêntica (Princípio I); nenhum artefato depende de estado externo ou convenção implícita fora da SDL.
2. **Imutabilidade da entrada** — o `GraphQLSchema` recebido nunca é mutado pela biblioteca.
3. **Preservação de metadados** — toda descrição/default do schema aparece no artefato correspondente quando existir (FR-003).
4. **Colisão de nomes impossível silenciosamente** — duplicatas após normalização produzem sufixo ordinal determinístico e são registradas no `MappingRegistry` (edge case do spec).
5. **Erros nunca vazam internals** — qualquer falha de conversão/registro/execução vira `StructuredError` com `code` + `message` seguros (FR-008; edge cases: schema vazio, unions/interfaces não resolvidas, lista aninhada, execução com resolver ausente).

## Estados

N/A — não há máquina de estados; a conversão é uma única passagem determinística por requisição de registro, e o servidor MCP permanece stateless (D6 do research).
