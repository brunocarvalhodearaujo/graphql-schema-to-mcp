# Contrato: opção `context` do apolloMcpPlugin

**Recurso**: `005-apollo-plugin-context` | **Data**: 2026-12-24
**Contrato pai**: [specs/004-apollo-server-plugin/contracts/apollo-plugin.md](../../004-apollo-server-plugin/contracts/apollo-plugin.md) — as garantias G1–G6 ali permanecem integralmente vigentes; este documento define somente o delta aditivo.

## Superfície pública (assinaturas normativas)

```ts
// src/apollo/options.ts (re-exportado por src/index.ts)
export interface ApolloMcpContextFactory {
  (request: http.IncomingMessage): unknown | Promise<unknown>;
}

export interface ApolloMcpPluginOptions {
  port?: number;             // inalterado
  serverName?: string;       // inalterado
  serverVersion?: string;    // inalterado
  context?: ApolloMcpContextFactory;  // NOVO — opcional
}
```

Adição também em `SchemaToMcpOptions` (campo interno de threading, opcional e aditivo):

```ts
export interface SchemaToMcpOptions {
  schema: GraphQLSchema;
  mcpServer: McpServer;
  contextValue?: unknown;    // NOVO — opcional; default undefined = comportamento atual
}
```

## Garantias normativas do delta

- **G-C1 (computação única por requisição)**: com `context` presente, a factory é invocada exatamente **uma vez** por requisição HTTP `POST /mcp` aceita — após os guardas de rota e a validação do corpo JSON, antes da criação do transporte/`McpServer` da troca. O resultado (resolvido via `await`, cobrindo valores síncronos e Promises) é compartilhado por todas as ferramentas/leitura de resources derivadas daquela requisição. Semântica equivalente ao `context` do `expressMiddleware` documentado pelo Apollo.
- **G-C2 (isolamento entre requisições)**: nenhuma referência ao valor de contexto de uma requisição vaza para outra; concorrentes com cabeçalhos distintos observam exclusivamente seus próprios valores (estrutural: closure por `handleRequest`, transporte+McpServer novos por request).
- **G-C3 (retrocompatibilidade)**: omitir `context` preserva 100% do comportamento atual (fábrica, listener, tools, resources, erros). O campo `contextValue` de `SchemaToMcpOptions` com default ausente também não muda nada para uso autônomo. Nenhum nome público existente é renomeado ou removido ⇒ mudanças MINOR no semver, nunca MAJOR.
- **G-C4 (validação fail-fast)**: `context` definido e não-funcional ⇒ exceção canônica (`SCHEMA_ERROR`, `field: 'context'`) lançada **sincronicamente** na chamada de `apolloMcpPlugin(...)`, antes de qualquer efeito colateral (porta fechada, nenhum listener). Mesma regra do envelope existente para os demais campos.
- **G-C5 (sem vazamento)**: o valor retornado pela factory nunca aparece em logs nem em mensagens visíveis ao cliente MCP — incluindo quando a própria factory falha (envelope `EXECUTION_ERROR` com mensagem fixa e determinística) ou quando um resolver depende dele. Conteúdo do contexto é tratado como sensível por padrão (tokens são caso de uso típico).
- **G-C6 (mapeamento intocado)**: nenhuma regra própria de schema→MCP é criada — o contexto viaja pelo `schemaToMcp` existente (G2 da feature 004); tools/resources continuam 100% derivadas e rastreáveis ao SDL (Princípio I). O schema nunca é mutado para carregar contexto.
- **G-C7 (shutdown inalterado)**: `drainServer`/`serverWillStop` permanecem idempotentes; o valor de contexto não estende a vida de nenhum handle/recursos além do ciclo de vida já existente por request.

## Contrato de tipos do argumento da factory (Q2=A)

O factory recebe **o objeto HTTP bruto** (`http.IncomingMessage`) tal como chegou ao listener:
`request.method`, `request.url`, `request.headers` disponíveis; **não** há parsing/pré-leitura de corpo
pelo bridge para essa função (o corpo é consumido depois pelo transporte JSON-RPC). O segundo parâmetro
do Express (`res`) **não** é repassado — decisão registrada em research D3 (YAGNI; resposta gerada pelo
transporte/SDK, sem papel do consumidor aqui).

## Matriz de erros e resultados observáveis

| Condição | Comportamento normativo | Código/field |
|---|---|---|
| `context: 'string'` ou outro não-função na fábrica | Lançamento síncrono canônico apontando o campo | `SCHEMA_ERROR`, `field=context` |
| Factory lança/rejeita (sync/async) | Envelope `EXECUTION_ERROR`, mensagem fixa determinística; internals/contexto nunca expostos nem logados | `EXECUTION_ERROR` |
| Factory retorna `undefined`/`null` | Equivalente a ausência de contexto (`contextValue: undefined`) | — |
| Requisição fora de rota/método (404/405) ou JSON malformado (400) | Factory **não** é invocada para essas requisições | (comportamento 004) |

## Mapeamento requisito → garantia

| Requisito da spec | Garantia(s) que a cobre(m) |
|---|---|
| FR-001 (opção opcional; omissão = zero regressão) | G-C3, G-C7 |
| FR-002 (computação por requisição; contexto nos resolvers das tools) | G-C1, G-C2, G-C6 |
| FR-003 (mesma semântica para resources) | G-C1, G-C6 |
| FR-004 (rejeição síncrona canônica de não-função) | G-C4 |
| FR-005 (erros estruturados sem vazamento; nada em logs) | G-C5 |
| FR-006 (nomes públicos estáveis; aditivo) | G-C3 |
| FR-007 (sem import de `@apollo/server`; cobertura ≥95%; TDD) | guard estático existente (`src/apollo/optin.spec.ts`) + plano de tarefas da Fase 2 |
