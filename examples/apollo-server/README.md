# apollo-server — Apollo Server v6 hospeda o schema; o plugin expõe MCP

Integração opt-in (feature 004): o `ApolloServer` continua servindo seu schema GraphQL
exatamente como antes, e a fábrica `apolloMcpPlugin()` registra um listener HTTP
**dedicado** que serve as tools/resources MCP derivadas do mesmo schema em
`http://127.0.0.1:3001/mcp` (Streamable HTTP stateless — transporte novo por request,
mapeamento 100% `schemaToMcp`, nenhuma regra própria).

## Arquivos

| Arquivo | Papel |
| --- | --- |
| [`server.ts`](./server.ts) | ApolloServer v6 + `startStandaloneServer` (GraphQL) + plugin MCP em porta dedicada. |
| [`client.ts`](./client.ts) | Cliente MCP streamable; verifica descoberta 1:1, execução e envelope canônico de erro. |
| [`standalone.d.ts`](./standalone.d.ts) | Shim de tipos do subcaminho `@apollo/server/standalone` (o pacote é ESM-only com `exports`; o tsconfig usa resolução node10). Só tipagem — nenhuma implementação. |

## Executar (dois terminais)

```bash
# terminal 1 — servidor (GraphQL em 4000, MCP em 3001; ajuste com GRAPHQL_PORT/MCP_PORT):
npm run example:apollo

# terminal 2 — cliente (verifica e sai com código 0):
npm run example:apollo:client
# ou apontando para outra instância:
node dist-examples/examples/apollo-server/client.js --url http://127.0.0.1:3001/mcp
```

## O que observar

- **Zero efeito sem registro**: chamar `apolloMcpPlugin()` sem passá-lo em `plugins` não
  abre porta nenhuma (G1). Sem o plugin, a porta 3001 nunca é tocada.
- **Ciclo de vida do Apollo de verdade**: `server.stop()` dispara `drainServer`/`serverWillStop`
  do plugin — as portas GraphQL e MCP são liberadas juntas, sem handles vazados (G4/SC-003).
- **Stateless por request**: cada POST `/mcp` cria transporte + `McpServer` novos; reiniciar o
  servidor com o mesmo schema produz descoberta idêntica, sem duplicação.
- **Erros estruturados**: entrada inválida vira `[graphql-schema-to-mcp] INVALID_INPUT: ... | field=<nome>`
  em uma linha — nada de stack trace ao cliente (G5/SC-004).
- **Limitação conhecida**: hot reload de schema não é suportado pelo plugin — alterações no
  schema exigem reiniciar o processo (fora do escopo mínimo, ver spec.md "Fora de escopo").

## Relação com as outras histórias

Diferentemente de [`express-http/`](../express-http/) (você escreve o servidor HTTP), aqui o
Apollo é o host e a ponte MCP é um plugin. O transporte e o roteamento são os mesmos padrões
stateless já usados no repositório (`NodeStreamableHTTPServerTransport`, `sessionIdGenerator: undefined`).