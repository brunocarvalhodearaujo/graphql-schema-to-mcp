# Quickstart de Validação (Fase 1): Integração Apollo Server como plugin

**Recurso**: `004-apollo-server-plugin` | **Data**: 2026-12-24

Objetivo: validar ponta a ponta que um consumidor Apollo Server v6 expõe tools/resources MCP do seu
próprio schema via o listener dedicado da integração — e que nada acontece para quem não registra o
plugin. Este roteiro é reproduzido pelos testes de integração da Fase 2 (research D7) e pelo exemplo
`examples/apollo-server`.

## Pré-requisitos

- Node ≥ 22.18 (exigência do Apollo Server v6); o repositório já roda em CommonJS/ES2022 target.
- Dependências de dev instaladas: `@apollo/server ^6.0.1` e `@modelcontextprotocol/node` (promovido
  a runtime na Fase 2).

## Passo 1 — Servidor Apollo com o plugin

```ts
// examples/apollo-server/server.ts (esqueleto de referência)
import { ApolloServer } from '@apollo/server';
import { startStandaloneServer } from '@apollo/server/standalone';
import { buildSchema } from 'graphql';
import { apolloMcpPlugin } from 'graphql-schema-to-mcp';

const schema = buildSchema(`
  type Query { greeting(name: String!): String }
`);

const server = new ApolloServer({
  schema,
  plugins: [apolloMcpPlugin({ port: 3001 })], // opt-in explícito
});

const { url } = await startStandaloneServer(server, { listen: { port: 4000 } });
console.log(`GraphQL em ${url}`);
console.log('MCP (Streamable HTTP) em http://localhost:3001/mcp');
```

## Passo 2 — Descoberta MCP via cliente

```ts
// exemplos de client: examples/apollo-server/client.ts + padrão já usado nos testes do 002
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'; // import raiz (corrigido: não existe subcaminho '/streamableHttp' na família 2.x — ver contracts do feature 002)

const client = new Client({ name: 'quickstart', version: '0.1' });
await client.connect(new StreamableHTTPClientTransport(new URL('http://localhost:3001/mcp')));

const tools = await client.listTools();
// esperado: 1 tool derivada do field `greeting`, mesmo nome/descrição/validação que
// schemaToMcp produziria para o mesmo schema (paridade SC-001)
```

**Esperado (SC-001)**: lista de tools idêntica à produzida por
`schemaToMcp({ schema, ... })` diretamente no mesmo `GraphQLSchema`; chamada da tool com input válido
retorna o resultado do resolver; input inválido é rejeitado com o envelope canônico.

## Passo 3 — Ciclo de vida (SC-003)

1. Encerrar com `await server.stop()` → `drainServer`/`serverWillStop` liberam porta 3001 sem
   handles abertos; processo encerra normalmente (sem timers pendentes).
2. Reiniciar o mesmo servidor no mesmo processo/porta → descoberta idêntica, sem duplicação de
   tools/resources (statelessness por request + ciclo dedicado).

## Passo 4 — Isolamento opt-in (US3)

- Sem `plugins: [apolloMcpPlugin(...)]`: porta 3001 nunca é aberta; nenhum listener existe.
- Sem import do pacote em um projeto sem Apollo: nenhum efeito (o objeto retornado pela fábrica não
  abre nada sozinho).

## Passo 5 — Erros estruturados (SC-004)

- `apolloMcpPlugin({ port: -1 })` → lança erro no formato `[graphql-schema-to-mcp] SCHEMA_ERROR: ...`
  sem stack trace vazada ao cliente.
- Schema inválido entregue ao serviço → falha em `serverWillStart`, startup do Apollo aborta com
  diagnóstico legível (sem segredos).

## Critério de saída da validação

Passos 1–5 reproduzíveis; cobertura global ≥95% mantida (FR-008); nenhum arquivo de `src/` **importa**
`@apollo/server`. Verificação precisa (imports/require reais — menções em comentários documentam a
regra D2 e não são imports):

```bash
grep -rnE "(from|require\()[[:space:]]*['\"]@apollo/server" src/   # sem saída ⇒ regra D2 atendida
```
