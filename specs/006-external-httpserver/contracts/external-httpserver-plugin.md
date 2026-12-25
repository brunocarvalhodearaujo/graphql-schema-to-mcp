# Contrato Normativo: anexação MCP em `http.Server` externo do `apolloMcpPlugin`

**Recurso**: `006-external-httpserver` | **Data**: 2026-12-25

Este contrato substitui as garantias de servir do contrato `specs/004-apollo-server-plugin/contracts/apollo-plugin.md` (G1–G4, parte da seção "serviço") e a extensão de contexto de `specs/005-apollo-plugin-context/contracts/plugin-context.md` permanece integralmente vigente onde não colidir — nenhuma regra de mapeamento schema→MCP é definida ou alterada aqui (pertence a `schemaToMcp`). É o insumo direto dos testes de contrato da Fase 2.

## Assinatura

```ts
// src/apollo/options.ts + src/apollo/plugin.ts (evolução in-place)
import type { Server as HttpServer } from 'node:http';

export interface ApolloMcpPluginOptions {
  httpServer: HttpServer;     // OBRIGATÓRIO — o chamador é dono do bind/ciclo de vida
  serverName?: string;        // default 'graphql-schema-to-mcp'
  serverVersion?: string;     // default: versão do pacote
  context?: (req: import('node:http').IncomingMessage) => unknown | Promise<unknown>;
}

// Forma real do plugin (tipos do pacote — import SOMENTE DE TIPO, revisado pelo commit 007d3a0):
import type { ApolloServerPlugin } from '@apollo/server';

export type ApolloServerPluginLike = ApolloServerPlugin;

export function apolloMcpPlugin(options: ApolloMcpPluginOptions): ApolloServerPluginLike;
```

- `port` saiu da assinatura (remoção incompatível — escopo MAJOR, FR-006/Q1=opção C). O pacote usa `@apollo/server` **apenas como tipos**, exclusivamente em `src/apollo/plugin.ts` (exceção aprovada pelo guard estático `optin.spec.ts`, revisado); nada de valor do pacote no runtime published.
- No tipo real do pacote, `serverWillStart` e os métodos de listener (`drainServer`/`serverWillStop`) são **opcionais**; a nossa fábrica continua devolvendo ambos sempre — essa garantia passa a ser fixada por teste (pinning em runtime), não pelo sistema de tipos.
- A validação é síncrona na fábrica: chamada sem `httpServer` válido ⇒ erro canônico `SCHEMA_ERROR` (`field=httpServer`) antes de qualquer efeito colateral; `port` explícito ⇒ erro canônico `SCHEMA_ERROR` (`field=port`) com mensagem de migração (sem fallback que abra porta).

## Garantias normativas

### G-E1 — Anexação sem bind: o servidor é do chamador
- O plugin serve `/mcp` no `httpServer` recebido e **jamais chama `listen()` nem `close()`** nesse servidor (FR-002/FR-005). Colocar para ouvir, escolher porta/host/TLS e encerrar são exclusivamente do chamador. (US1 s2, US3)

### G-E2 — Pass-through integral das demais rotas
- Requisições cujo pathname não seja exatamente `/mcp` são entregues aos listeners `'request'` originais capturados na anexação, **em ordem original** e com o mesmo comportamento que teriam sem o plugin (FR-003/SC-002). Nenhuma resposta original é suprimida ou duplicada. Caminhos como `/mcp/x` seguem as regras vigentes do contrato 004 para caminhos desconhecidos, sem interceptar o comportamento original quando houver handler. (US2)

### G-E3 — Rejeição determinística de duplicatas
- Anexar uma segunda instância do plugin a um servidor já com `/mcp` anexado aborta o startup dessa instância com erro canônico `SCHEMA_ERROR` (`field=httpServer`, mensagem fixa apontando o conflito). Não existe dupla execução, ordem não-determinística de handlers nem roteamento implícito por fábrica. (FR-008/Q1=opção A)

### G-E4 — Equivalência total do endpoint `/mcp`
- Guardas de rota/método (POST apenas; GET/DELETE→405; outros→405), parsing de corpo com `INVALID_INPUT` canônico para JSON malformado, transporte stateless por request (`NodeStreamableHTTPServerTransport`, `sessionIdGenerator: undefined`, `enableJsonResponse: true`) e envelope canônico de erros são idênticos ao contrato 004. A opção `context` (005) continua computada uma vez por requisição aceita, antes do transporte; falha da factory ⇒ `EXECUTION_ERROR` de mensagem fixa sem vazar conteúdo/logs. (FR-004/SC-001)

### G-E5 — Drain gracioso
- `drainServer()` resolve somente após as trocas `POST /mcp` já aceitas e em voo concluírem (contador `inFlight`, data-model § 2); requisições aceitas nunca são abortadas. Durante o encerramento, novas POSTs `/mcp` recebem envelope `EXECUTION_ERROR` de mensagem fixa; outras rotas seguem o pass-through (G-E2). Idempotente. (FR-005/Q2=opção A)

### G-E6 — Shutdown seguro e idempotente
- `serverWillStop()` marca o endpoint como encerrado, remove o servidor do registro de anexações (reanexação posterior é possível e determinística) e não toca o servidor do chamador. Chamadas repetidas não lançam; servidor já fechado pelo chamador ⇒ no-op seguro sem erro opaco. (US3, caso de borda)

### G-E7 — Sem codes novos, sem segredos
- Todos os erros usam `ERROR_CODES` existentes (`SCHEMA_ERROR`/`INVALID_INPUT`/`EXECUTION_ERROR`); nenhuma mensagem vazia stack traces, paths ou conteúdo do contexto; nada que o plugin compute é logado além de texto já sanitizado/padrão. (FR-007, política 004/005)

## Não-objetivos deste contrato
- Nenhum transporte novo (Streamable HTTP stateless permanece); nenhuma regra nova de schema→MCP.
- Suporte a frameworks de servidor no runtime do pacote (YAGNI): o anexo opera sobre `node:http` puro; Express/Fastify funcionam via o `http.Server` subjacente ao `listen()` deles, sem código específico.
- Subscription/SSE de longa duração: fora do modelo stateless vigente — herda os limites do contrato 004.

## Migração (escopo MAJOR — obrigatória junto da publicação)
- Remover `{ port }` de toda configuração; passar `{ httpServer }`. Consumidor que ainda passa `port` recebe erro canônico síncrono na fábrica com mensagem de migração (sem comportamento silencioso). Nota de migração entra no CHANGELOG/README do release MAJOR.
