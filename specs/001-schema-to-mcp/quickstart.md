# Quickstart de Validação (Fase 1)

**Recurso**: `001-schema-to-mcp` | **Data**: 2026-12-24

Guia de cenários validáveis ponta a ponta que provam que a feature funciona. Detalhes de mapeamento vivem em [contracts/schema-mapping.md](./contracts/schema-mapping.md); contratos da API em [contracts/public-api.md](./contracts/public-api.md) e de erros em [contracts/error-contract.md](./contracts/error-contract.md); entidades internas em [data-model.md](./data-model.md).

## Pré-requisitos

- Node.js instalado (versão mínima alinhada ao SDK MCP v1.x adotado — verificar engine do `@modelcontextprotocol/sdk`).
- Dependências do repositório instaladas (`npm install`), incluindo `graphql` ^17, `@modelcontextprotocol/sdk` ^1.32.3 e `zod` 4.x (verificados no `node_modules` atual).
- **tsconfig.json criado** com `module: commonjs`, `strict`, `esModuleInterop`, `types: ["jest", "node"]` e saída em `dist/` — pré-condição bloqueante verificada como ausente no estado atual do repo (D8 do research); sem ele o build/teste não compilam.

## Setup / Comandos

| Ação | Comando |
|------|---------|
| Instalar deps | `npm install` |
| Typecheck/Build | `npm run build` (tsc) — deve sair 0 após tsconfig existir |
| Suíte completa (TDD gate) | `npm test` — Jest com threshold global de cobertura 95% |
| Teste único de contrato | `npx jest src/mapping/__tests__/type-to-zod.test.ts` |
| Servidor de exemplo (Express, stateless) | ver §2 — script do exemplo em `examples/express-server.ts` |

## Cenários validáveis

### V1 — Registro automático expõe operações (US1 / SC-001)

1. Criar schema mínimo: `type Query { ping: String }`, `type Mutation { noop: Boolean }` com descrições na SDL.
2. Chamar `schemaToMcp({ schema, mcpServer })` uma única vez contra um `McpServer` novo.
3. **Esperado**: listagem de tools do servidor contém entradas para `ping` e `noop` (nomes kebab-case estáveis — §2 do contrato de mapeamento), com descriptions preservadas da SDL; nenhuma declaração manual foi necessária.

### V2 — Metadados e defaults preservados (FR-003)

1. Schema com campo descrito na SDL e argumento com default (`isCompleted: Boolean = false`).
2. **Esperado**: a tool gerada traz a descrição do campo; o shape zod do argumento opcional carrega `.default(false)` inspecionável via JSON Schema gerado pelo SDK.

### V3 — Validação de inputs obrigatórios vs opcionais (FR-004 / SC-003)

1. Tool derivada de `todo(id: ID!, isCompleted: Boolean = false): Todo`.
2. Chamar sem `id`; depois com `id` inválido (ex.: objeto).
3. **Esperado**: ambas falham antes da execução GraphQL com envelope do contrato de erros (`INVALID_INPUT`, mensagem segura, sem stack/paths); chamada válida executa e retorna dados.

### V4 — URIs parametrizadas para tipos identificáveis (US2 / FR-006)

1. Schema `type Todo { id: ID! name: String! }` + `Query.todo(id: ID!): Todo`.
2. **Esperado**: resource template `graphql://todos/{id}` registrado com `list: undefined` (ou enumerável se houver query de lista correspondente); leitura da URI devolve o JSON do Todo; além disso, resource estático `graphql://types/todo` disponível no catálogo.

### V5 — Stateless multi-request (FR-007 / SC-004)

1. Subir o exemplo Express com `StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })`, transport novo por request.
2. Enviar 50+ requisições MCP sequenciais (initialize/list/read alternados).
3. **Esperado**: 100% processadas sem colisão de request IDs entre clientes; nenhum estado residual entre requests.

### V6 — Erros sem vazamento (FR-008 / US3)

1. Schema com resolver que lança erro contendo string de teste marcada como sensível; tool derivada do campo correspondente é invocada.
2. **Esperado**: resposta `isError: true` no envelope `[graphql-schema-to-mcp] EXECUTION_ERROR: …`; a string sensível **não** aparece ao cliente (testável por assertion direta no contrato de erros).

### V7 — Edge cases do spec

- Schema sem Query/Mutation (só types) → registra catálogo de tipos sem erro;
- Lista aninhada `[String!]!` e elementos nullable → mapeiam conforme §4 do contrato de mapeamento;
- Colisão de nomes normalizados (`create_todo` vs `createTodo`) → sufixo ordinal determinístico, registrado no MappingRegistry;
- Union/interface em argumento → validado como unknown + description dos concretos (nunca inventa estrutura).

## Critério de pronto do exemplo Express

Executar o exemplo e verificar com um cliente MCP manual (ex.: SDK client ou inspector):

1. `POST /mcp` initialize bem-sucedido em modo stateless;
2. `tools/list` retorna as tools do schema de demonstração;
3. `resources/read` em uma URI de template devolve conteúdo JSON coerente com o tipo consultado.

## Referências

- Mapeamento determinístico: [contracts/schema-mapping.md](./contracts/schema-mapping.md)
- Contrato da função principal: [contracts/public-api.md](./contracts/public-api.md)
- Formato/segurança de erros: [contracts/error-contract.md](./contracts/error-contract.md)
- Estruturas internas e regras de validação: [data-model.md](./data-model.md)
