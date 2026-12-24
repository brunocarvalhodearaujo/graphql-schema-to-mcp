# Contrato Normativo: `apolloMcpPlugin` (integração Apollo Server)

**Recurso**: `004-apollo-server-plugin` | **Data**: 2026-12-24

Este contrato normatiza a fábrica do plugin e seus garantias. Ele é o insumo direto dos testes de
contrato da Fase 2 (tasks.md). Herda os princípios gerais de `specs/001-schema-to-mcp/contracts/public-api.md`;
nenhuma regra de mapeamento schema→MCP é definida ou alterada aqui — tudo isso pertence a
`schemaToMcp`.

## Assinatura

```ts
// src/apollo/plugin.ts (novo; superfícies existentes em src/index.ts inalteradas)
export interface ApolloMcpPluginOptions {
  port?: number;           // default 3001
  serverName?: string;     // default 'graphql-schema-to-mcp'
  serverVersion?: string;  // default: versão do pacote
}

export type ApolloServerPluginLike = {
  serverWillStart(service: { schema: GraphQLSchema }): Promise<{
    drainServer(): Promise<void>;
    serverWillStop(): Promise<void>;
  }>;
};

export function apolloMcpPlugin(options?: ApolloMcpPluginOptions): ApolloServerPluginLike;
```

O retorno é um objeto plano estruturalmente compatível com o que `new ApolloServer({ plugins: [...] })`
espera do v4+ (inclui v6). O pacote **não** importa nada de `@apollo/server`.

Alinhamento pós-design (verificado contra os tipos reais de `@apollo/server` 6.x instalados):
`GraphQLServerListener.drainServer` é declarado `(): Promise<void>` — o contrato acima reflete a
assinatura real (era descrita como síncrono-void na primeira redação); a semântica é inalterada.

## Garantias normativas

### G1 — Opt-in total, zero efeito colateral sem registro
- Importar/chamar `apolloMcpPlugin` sem registrá-lo no Apollo Server **não abre porta, não cria
  listener e não carrega `@apollo/server`**. Todo efeito colateral acontece somente após
  `serverWillStart(service)` ser invocado pelo servidor. (US3/FR-005)

### G2 — Reutilização integral do mapeamento
- As tools/resources expostas pelo endpoint `/mcp` são exatamente as produzidas por
  `schemaToMcp({ schema, ... })` para o mesmo `GraphQLSchema`. Nomes, descrições e validação de
  entrada idênticos (paridade 1:1 verificável — SC-001). Nenhum mapeamento próprio do plugin.

### G3 — Estado stateless por request
- Cada request MCP cria transporte + `McpServer` novos; nenhum estado persiste entre requests ou
  entre reinicializações do Apollo. Reinicializar o servidor com o mesmo schema produz descoberta
  idêntica (sem duplicação visível ao cliente). (US2/SC-003)

### G4 — Ciclo de vida isolado e limpo
- Cada chamada da fábrica retorna um ciclo independente (duas instâncias = dois listeners em portas
  distintas, sem estado compartilhado). `drainServer` fecha conexões ativas; `serverWillStop` encerra
  o `http.Server`; ambos são idempotentes (chamados repetidamente não lançam nem vazam handles).
  Após stop completo, a porta é liberada para reuso imediato.

### G5 — Erros estruturados, sem vazamento
- Options inválidas e schema inválido do serviço lançam erro no formato canônico de `src/errors.ts`
  (`[graphql-schema-to-mcp] <CODE>: ...`). Nenhum novo code no enum fechado (research D5). Respostas
  MCP ao cliente nunca contêm stack traces, internals ou segredos. (SC-004)

### G6 — Transporte e roteamento estáveis
- Endpoint único: `POST /mcp`, Streamable HTTP stateless (`sessionIdGenerator: undefined`,
  `enableJsonResponse: true`) via `NodeStreamableHTTPServerTransport`. Método/rotas fora de `POST /mcp`
  respondem como definido pelo transporte (405 p/ GET/DELETE). Mudanças nisso são MAJOR.

### G7 — Superfície pública retrocompatível
- `schemaToMcp` e tipos existentes permanecem byte a byte; adição é puramente acumulativa. Renomear
  `apolloMcpPlugin` ou qualquer ferramenta derivada é mudança incompatível (MAJOR).

## Não-objetivos deste contrato

Hot reload de schema; transportes alternativos (stdio/InMemory) dentro do plugin; gateways federados
como cenário documentado; options de logging injetável; multiplataforma além do padrão Node/APollo v6.
