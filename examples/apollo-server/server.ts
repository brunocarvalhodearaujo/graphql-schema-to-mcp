/**
 * História: Apollo Server v6 como host — plugin `apolloMcpPlugin` anexo a um servidor HTTP
 * do CHAMADOR (feature 006: superfície externa, escopo MAJOR).
 *
 * O Apollo continua servindo o schema GraphQL exatamente como antes; a integração opt-in
 * registra agora um dispatcher que anexa as tools e resources MCP derivadas do MESMO schema via
 * `POST /mcp` (Streamable HTTP stateless) ao servidor recebido por `httpServer`. Nenhum
 * transporte novo é inventado: o mapeamento schema→MCP é 100% `schemaToMcp`, e quem vincula a
 * porta e fecha conexões é sempre o chamador (FR-005), nunca o plugin.
 *
 * Feature 005 (quickstart V7): o plugin passa a registrar também uma **factory de contexto**
 * que lê o header personalizado `x-token` do IncomingMessage bruto da requisição MCP. O valor
 * computado UMA vez por requisição aceita vira o contexto GraphQL daquela troca — o resolver
 * `greet` (sobrescrito APENAS neste exemplo, abaixo) passa a ecoá-lo, provando a paridade com
 * o contrato do `expressMiddleware` em um servidor Apollo real. Fora do caminho MCP (GraphQL
 * direto), não há token no contexto e o comportamento permanece idêntico ao original.
 *
 * Ciclo de vida real (research D7): o Apollo chama `serverWillStart(service)` com o
 * `GraphQLServerContext` verdadeiro no startup e dispara `drainServer`/`serverWillStop`
 * no shutdown — o encerramento do MCP é uma transição de estado do anexo; o servidor HTTP
 * pertence integralmente ao chamador (FR-005).
 *
 * Executar: `npm run example:apollo` (GraphQL em 4000; MCP em 3001; ajuste com GRAPHQL_PORT/MCP_PORT).
 *
 * ESTADO INTERMEDIÁRIO DA MIGRAÇÃO SC-004 (T004): o MCP ainda vive num servidor próprio em
 * `MCP_PORT`, mas criado e VINCULADO por este chamador (`node:http` puro) — comportamento de
 * runtime idêntico ao listener dedicado da feature 004, só que com a posse do bind deslocada.
 * A consolidação na topologia de servidor único (research D7, T012) reescreve este arquivo.
 */

import { ApolloServer } from '@apollo/server';
import { startStandaloneServer } from '@apollo/server/standalone';
import type { GraphQLSchema } from 'graphql';
import http from 'node:http';
import { apolloMcpPlugin } from '../../src';
import { buildDemoSchema } from '../shared/demo-schema';

const GRAPHQL_PORT = Number(process.env.GRAPHQL_PORT ?? 4000);
const MCP_PORT = Number(process.env.MCP_PORT ?? 3001);

/** Nome do header personalizado lido pela factory de contexto (quickstart V7). */
const CONTEXT_HEADER = 'x-token';

/**
 * Sobrescreve o resolver de `greet` neste exemplo para observar o contexto da requisição.
 * Com `token` no contexto (chamada MCP com header), a saudação passa a ecoá-lo; sem token
 * (caminho GraphQL direto do Apollo ou plugin sem `context`), devolve a saudação original —
 * retrocompatibilidade preservada (G-C3). O campo é reescrito por completo de propósito: o
 * resolver original vive no schema compartilhado e outros exemplos não devem ser afetados.
 */
function attachContextAwareGreet(schema: GraphQLSchema): void {
  const greetField = schema.getQueryType()?.getFields().greet;
  if (!greetField) {
    throw new Error('[apollo-server] campo greet ausente no schema de demonstração');
  }

  greetField.resolve = (_source, args, context) => {
    const name = String((args as Record<string, unknown>).name ?? '');
    const base = `Olá, ${name}!`;
    const token = (context as { [CONTEXT_HEADER]?: unknown } | undefined)?.[CONTEXT_HEADER];
    return typeof token === 'string' && token.length > 0 ? `${base} (${CONTEXT_HEADER}=${token})` : base;
  };
}

async function main(): Promise<void> {
  const schema = buildDemoSchema();
  attachContextAwareGreet(schema);

  // Servidor MCP próprio do CHAMADOR: `node:http` puro, porta efêmera configurável via
  // MCP_PORT. O plugin apenas anexa o dispatcher (FR-005/FR-006): ele nunca vincula nem fecha.
  const mcpServer = http.createServer();
  await new Promise<void>((resolve, reject) => {
    mcpServer.once('error', reject);
    mcpServer.listen(MCP_PORT, '127.0.0.1', () => {
      mcpServer.removeListener('error', reject);
      resolve();
    });
  });

  const server = new ApolloServer({
    // O schema de demonstração compartilhado: mesma SDL que as outras histórias, com os
    // resolvers in-memory já anexados — o "lado da aplicação" típico de um consumidor real.
    schema,
    plugins: [
      apolloMcpPlugin({
        httpServer: mcpServer,
        serverName: 'graphql-schema-to-mcp-apollo-example',
        // Feature 005 (Q2=A / research D3): a factory recebe o objeto HTTP bruto da requisição
        // e devolve o contexto GraphQL daquela troca. Sem `context`, nada muda (G-C3).
        context: (req) => ({
          [CONTEXT_HEADER]: req.headers[CONTEXT_HEADER]
        }),
      }),
    ],
  });

  // startStandaloneServer executa server.start() internamente (o que dispara o
  // serverWillStart do plugin → anexação MCP no servidor acima) e publica o GraphQL em HTTP.
  const { url } = await startStandaloneServer(server, { listen: { port: GRAPHQL_PORT } });

  console.log(`[apollo-server] GraphQL servido em ${url}`);
  console.log(`[apollo-server] MCP (stateless, opt-in) em http://127.0.0.1:${MCP_PORT}/mcp`);

  // Shutdown gracioso: o Apollo invoca drainServer/serverWillStop do plugin (transição de
  // estado do anexo; nunca toca o servidor), e DEPOIS o chamador fecha seu próprio servidor —
  // bind/close pertencem integralmente a quem o criou (FR-005).
  process.on('SIGINT', () => {
    void server
      .stop()
      .then(async () => {
        mcpServer.closeAllConnections();
        await new Promise<void>((resolve) => {
          mcpServer.close(() => resolve());
        });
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
