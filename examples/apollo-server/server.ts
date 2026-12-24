/**
 * História: Apollo Server v6 como host — plugin `apolloMcpPlugin` em porta MCP dedicada.
 *
 * O Apollo continua servindo o schema GraphQL exatamente como antes; a integração opt-in
 * (contracts/apollo-plugin.md G1) registra um listener HTTP **separado** que serve as tools
 * e resources MCP derivadas do MESMO schema via `POST /mcp` (Streamable HTTP stateless).
 * Nenhum transporte novo é inventado: o mapeamento schema→MCP é 100% `schemaToMcp`.
 *
 * Ciclo de vida real (research D7): o Apollo chama `serverWillStart(service)` com o
 * `GraphQLServerContext` verdadeiro no startup e dispara `drainServer`/`serverWillStop`
 * no shutdown — a porta MCP é liberada junto com a do GraphQL.
 *
 * Executar: `npm run example:apollo` (GraphQL em 4000; MCP em 3001; ajuste com GRAPHQL_PORT/MCP_PORT).
 */

import { ApolloServer } from '@apollo/server';
import { startStandaloneServer } from '@apollo/server/standalone';
import { apolloMcpPlugin } from '../../src';
import { buildDemoSchema } from '../shared/demo-schema';

const GRAPHQL_PORT = Number(process.env.GRAPHQL_PORT ?? 4000);
const MCP_PORT = Number(process.env.MCP_PORT ?? 3001);

async function main(): Promise<void> {
  const server = new ApolloServer({
    // O schema de demonstração compartilhado: mesma SDL que as outras histórias, com os
    // resolvers in-memory já anexados — o "lado da aplicação" típico de um consumidor real.
    schema: buildDemoSchema(),
    plugins: [
      apolloMcpPlugin({
        port: MCP_PORT,
        serverName: 'graphql-schema-to-mcp-apollo-example',
      }),
    ],
  });

  // startStandaloneServer executa server.start() internamente (o que dispara o
  // serverWillStart do plugin → listener MCP na porta dedicada) e publica o GraphQL em HTTP.
  const { url } = await startStandaloneServer(server, { listen: { port: GRAPHQL_PORT } });

  console.log(`[apollo-server] GraphQL servido em ${url}`);
  console.log(`[apollo-server] MCP (stateless, opt-in) em http://127.0.0.1:${MCP_PORT}/mcp`);

  // Shutdown gracioso: o Apollo invoca drainServer/serverWillStop de TODOS os plugins —
  // incluindo o listener MCP, que fecha conexões ativas e libera a porta (G4).
  process.on('SIGINT', () => {
    void server
      .stop()
      .then(() => {
        console.log('[apollo-server] encerrado — portas GraphQL e MCP liberadas');
        process.exit(0);
      })
      .catch((error: unknown) => {
        console.error('[apollo-server] falha no shutdown:', String(error));
        process.exit(1);
      });
  });
}

main().catch((error: unknown) => {
  console.error('[apollo-server] falha ao iniciar:', String(error));
  process.exit(1);
});