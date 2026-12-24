# Examples — graphql-schema-to-mcp

Uma **história** por diretório. Cada par `server.ts` + `client.ts` é executável e
auto-verificável: o `server.ts` é o que você faria deploy; o `client.ts` é o que um host
escreveria — conecta, exercita as tools geradas pelo `schemaToMcp()`, verifica os
resultados e sai com código 0 (falha ⇒ código ≠ 0).

Os exemplos usam o schema de demonstração em [`shared/demo-schema.ts`](./shared/demo-schema.ts)
(micro CRUD de tarefas) — scaffolding compartilhado, não é uma história em si.

## Pré-requisitos

```bash
npm install   # deps do repositório (graphql, @modelcontextprotocol/{server,client}, zod, express…)
```

Todos os exemplos são compilados por `tsconfig.examples.json` (saída em `dist-examples/`)
e importam a biblioteca direto de `src/` — não é preciso empacotar o pacote antes.

## Comece por aqui

| História | O que ensina | Como rodar |
| --- | --- | --- |
| [`quickstart-stdio/`](./quickstart-stdio/) | Menor servidor possível: `schemaToMcp()` transforma Query/Mutation em tools automaticamente; cliente stdio descobre e chama as tools (incl. default da SDL) | `npm run example` |

## HTTP

| História | O que ensina | Como rodar |
| --- | --- | --- |
| [`express-http/`](./express-http/) | Servidor MCP stateless sobre Express com `NodeStreamableHTTPServerTransport` de `@modelcontextprotocol/node` (transporte novo por request, JSON response); cliente HTTP verifica tools via Streamable HTTP | terminal 1: `npm run example:http:server`<br>terminal 2: `npm run example:http:client` |

## Apollo Server

| História | O que ensina | Como rodar |
| --- | --- | --- |
| [`apollo-server/`](./apollo-server/) | Integração opt-in (feature 004): ApolloServer v6 hospeda o schema e `apolloMcpPlugin()` expõe as tools/resources MCP em porta dedicada (`/mcp`, stateless), com ciclo de vida entregue pelo próprio Apollo | terminal 1: `npm run example:apollo`<br>terminal 2: `npm run example:apollo:client` |

## Verificação manual (opcional)

Para inspecionar as tools geradas com um cliente MCP de terceiros, aponte qualquer host
compatible (ex.: MCP Inspector) para o comando/URL da história escolhida. Os clientes
das histórias são apenas a forma automatizada e determinística de fazer a mesma checagem.

## Convenções

- Comentários de código em **inglês** para trabalho novo (a regra antiga em pt-BR está
  superseda — ver seção Language no README da raiz); identificadores e IDs técnicos em inglês.
- Nomes das tools derivados do SDL são estáveis (`createTodo` → `create-todo`) — se um
  exemplo depender de um nome, ele está documentado ali.
