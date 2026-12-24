# Modelo de Dados (Fase 1): Integração Apollo Server como plugin

**Recurso**: `004-apollo-server-plugin` | **Data**: 2026-12-24

## Entidades e superfícies

A feature não introduce persistência nem novas entidades de domínio. O "modelo" aqui é o
conjunto de superfícies tipadas que a fábrica do plugin expõe/consome, mais as invariantes de
estado do listener HTTP dedicado.

### 1. `ApolloMcpPluginOptions` (entrada da fábrica — todas opcionais)

| Campo | Tipo | Default | Papel |
|---|---|---|---|
| `port` | `number` (inteiro > 0 e ≤ 65535) | `3001` | Porta do listener HTTP dedicado que serve `/mcp` (Streamable HTTP). |
| `serverName` | `string` (não vazia) | `'graphql-schema-to-mcp'` | Nome reportado pelo `McpServer` interno (`initialize`). |
| `serverVersion` | `string` (não vazia) | versão do pacote (lida de `package.json` em build-time/require) | Versão reportada pelo `McpServer` interno. |

**Invariants**: nenhuma opção carrega credenciais ou segredos (constituição). Validação é
estrutural-síncrona na fábrica; valores inválidos lançam o envelope canônico de
`src/errors.ts`. Sem option de logger/transportes alternativos nesta iteration (YAGNI, research D5).

### 2. Objeto de plugin retornado (`ApolloServerPluginLike`)

Estrutura plana, estruturalmente compatível com a forma que o Apollo Server espera; **não**
herda/importa tipo do `@apollo/server` (research D2):

- `serverWillStart(service)`: assíncrono; captura `service.schema` (`GraphQLSchema` do serviço
  Apollo), constrói o listener e retorna `{ drainServer, serverWillStop }`.
- `drainServer()`: assíncrono (`Promise<void>`), alinhado ao `GraphQLServerListener` do Apollo v6
  real (verificado nos tipos instalados); fecha sockets pendentes; idempotente.
- `serverWillStop()`: assíncrono; encerra definitivamente o listener (fecha `http.Server`, libera
  porta); idempotente.

### 3. Listener HTTP dedicado (estado interno, por chamada de fábrica)

Ciclo de vida isolado (research D6), criado uma vez em `serverWillStart`:

- `http.Server` (`node:http`) bound em `options.port`; único roteamento: `POST /mcp`.
- Request lifecycle MCP (padrão stateless já consolidado, research D4): por request, um novo
  `NodeStreamableHTTPServerTransport` (`sessionIdGenerator: undefined`,
  `enableJsonResponse: true`) + novo `McpServer` populado via `schemaToMcp({ schema, mcpServer })`;
  transporte fechado no evento de fim da resposta. Nenhum estado entre requests.
- Recursos a liberar (registrados por abertura/fechamento do listener): socket do servidor HTTP;
  qualquer transporte remanescente aberto em drain (defensivamente fechado).

### 4. Superfície pública adicional (`src/index.ts`)

Adição puramente retrocompatível: export de `apolloMcpPlugin` + tipos
`ApolloMcpPluginOptions` / retorno do plugin. `schemaToMcp` e tipos existentes inalterados
(FR-005, constituição). Sem `exports` field novo no `package.json` (mantém semântica de
resolução do CommonJS atual — subpath não é necessário para este caso).

## Fluxos de dados

1. Apollo Server inicia → chama `serverWillStart(service)` com o contexto (contendo `schema`).
2. Fábrica valida options → constrói listener → bound → listener devolve handlers de shutdown.
3. Cliente MCP atinge `http://host:port/mcp` → transporte+McpServer por request → `schemaToMcp`
   a partir do schema capturado no passo 1 → tools/resources derivadas (determinísticas).
4. Apollo recebe stop (ou drena) → `drainServer` fecha conexões → `serverWillStop` encerra o
   listener. Sem vazamento de handles/temporizadores.

## Regras de validação e erros

- Options inválidas / schema inválido do serviço: erro estruturado via `src/errors.ts`
  (códigos existentes; nenhum novo — research D5). Falha em `serverWillStart` rejeita a promise →
  Apollo falha o startup com diagnóstico não-opaco ao mantenedor e sem segredos no log.
- Requests MCP inválidos: envelope canônico herda de `schemaToMcp`/transporte; nada novo é
  produzido pelo plugin em respostas ao cliente.
