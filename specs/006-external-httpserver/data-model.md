# Modelo de Dados: apolloMcpPlugin sobre http.Server Externo

**Recurso**: `006-external-httpserver` | **Data**: 2026-12-25 | **Plano**: [plan.md](./plan.md) | **Pesquisa**: [research.md](./research.md)

Recurso puramente transitório (memória do processo): nenhuma persistência, nenhum estado serializado. O modelo cobre superfícies tipadas e estado de runtime observável pelos testes.

## § 1 — Superfície de opções (tipada)

```ts
// src/apollo/options.ts (evolução in-place; nada de novo em ERROR_CODES)
export interface ApolloMcpPluginOptions {
  httpServer: import('node:http').Server; // OBRIGATÓRIO (FR-001); validado na fábrica
  serverName?: string;    // default 'graphql-schema-to-mcp' (inalterado)
  serverVersion?: string; // default: versão do pacote (inalterado)
  context?: ApolloMcpContextFactory; // inalterado (feature 005)
}

export interface ResolvedApolloMcpOptions {
  serverName: string;
  serverVersion: string;
  context: ApolloMcpContextFactory | undefined;
}
```

- `port` e `DEFAULT_MCP_PORT`: **removidos** (FR-006 / Q1=opção C). O campo não aparece em tipos nem em runtime.
- A referência ao `httpServer` validada é retida pela closure da fábrica (`plugin.ts`) — **não** viaja nas options resolvidas (§ 2), mantendo-as como snapshot de defaults/validação pura.
- Validação síncrona e ordenada na fábrica (research D5): forma do objeto → rejeição explícita de `port` presente (`SCHEMA_ERROR`, `field=port`, mensagem de migração) → `httpServer` obrigatório e `instanceof http.Server` (`SCHEMA_ERROR`, `field=httpServer`) → `serverName`/`serverVersion`/`context` como hoje.

## § 2 — Estado de runtime (por servidor anexado)

Mantido em `src/apollo/listener.ts` (módulo de anexação):

| Estado | Tipo | Escopo | Papel |
|---|---|---|---|
| `attachedServers` | `WeakMap<http.Server, AttachRecord>` | módulo (D2) | Detecta duplicatas; registra a instância que anexou cada servidor. Removido da chave quando `serverWillStop()` conclui. |
| `AttachRecord` | `{ listeners: Array<Function> }` | por registro | Listeners originais de `'request'` capturados na anexação (em ordem), para replay fiel (FR-003). Não são restaurados no stop (D4). |
| `inFlight` | `number` | por anexo | Contador de trocas `POST /mcp` aceitas e não finalizadas (D3). Incremento quando a requisição passa guardas de rota/método e validação de corpo; decremento no `res.on('close')`. |
| `state` | `'active' \| 'closing' \| 'stopped'` | por anexo | Máquina do endpoint: em `closing`, novas POSTs `/mcp` são recusadas com envelope canônico fixo; demais rotas sempre pass-through. |

## § 3 — Fluxo de dados (uma requisição MCP)

```
http.Server (do chamador, já listenado por ele)
  └─ dispatcher 'request' (listener.ts)
       ├─ pathname !== '/mcp'  → replay ordenado dos listeners capturados (FR-003/SC-002)
       └─ pathname === '/mcp'
            ├─ state !== 'active' → envelope EXECUTION_ERROR fixo ("endpoint MCP encerrado")
            ├─ GET/DELETE/outros métodos → 405 (inalterado, contrato 004 G6)
            ├─ POST: lê corpo → JSON inválido ⇒ INVALID_INPUT canônico (inalterado)
            ├─ context factory computada UMA vez por requisição aceita (feature 005)
            ├─ inFlight++; transporte NodeStreamableHTTPServerTransport novo por request
            ├─ McpServer ← schemaToMcp({ schema, mcpServer, contextValue })  (Princípio I — inalterado)
            └─ res.on('close') ⇒ transport.close(); inFlight--
```

## § 4 — Superfície de erros

Nenhum código novo: `ERROR_CODES` permanece `{INVALID_INPUT, SCHEMA_ERROR, EXECUTION_ERROR, REGISTRATION_CONFLICT}`. Modos novos (todos canônicos, mensagem única linha):

| Situação | Code | Field/marca | Momento |
|---|---|---|---|
| `httpServer` ausente ou não-`http.Server` | SCHEMA_ERROR | `httpServer` | fábrica (síncrona) |
| `port` explícito presente (campo removido) | SCHEMA_ERROR | `port` | fábrica (síncrona, migração) |
| Servidor já tem `/mcp` anexado por outra instância | SCHEMA_ERROR | `httpServer` | `serverWillStart` (aborta startup — FR-008) |
| POST `/mcp` após início de encerramento | EXECUTION_ERROR | mensagem fixa | request-time (D3/D4) |

## § 5 — Invariantes verificáveis

1. Nenhum caminho do produto chama `listen()` nem `close()` em um servidor recebido por fora (FR-005/US3).
2. Replay de rotas não-MCP preserva ordem e semântica dos listeners capturados; sem listener capturado, a requisição segue o comportamento padrão do Node (D1).
3. `drainServer()` resolve ⇔ `inFlight === 0` para trocas aceitas antes do início do encerramento — sem abortos (Q2=opção A).
4. Handlers de shutdown idempotentes; servidor fechado previamente pelo chamador ⇒ no-op seguro, sem erro opaco (US3/caso de borda).
5. Tools/resources expostas 1:1 com `schemaToMcp` para o mesmo schema (G2 herdado — nenhuma regra nova).
