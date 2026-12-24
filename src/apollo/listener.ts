/**
 * Listener HTTP dedicado da integração Apollo (T007 — US1).
 * Fonte de verdade: contracts/apollo-plugin.md G4/G5/G6, data-model.md § 3 e research D4/D6.
 *
 * Padrão de referência replicado de examples/express-http/server.ts: `node:http` puro (sem
 * Express no runtime do pacote) servindo Streamable HTTP **stateless** em POST /mcp — um
 * `NodeStreamableHTTPServerTransport` NOVO por request (`sessionIdGenerator: undefined`,
 * `enableJsonResponse: true`), fechado quando a resposta termina, e um `McpServer` novo
 * populado via `schemaToMcp` (estado zero entre requests e entre reinicializações).
 *
 * Ciclo de vida isolado por chamada da fábrica (research D6): não há estado compartilhado
 * global; `drain()`/`stop()` são idempotentes. Nenhum segredo é logado (constituição): o que
 * vai ao console é sempre texto já sanitizado pelo envelope canônico ou mensagem genérica.
 */

import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { McpServer } from '@modelcontextprotocol/server';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import type { GraphQLSchema } from 'graphql';
import { schemaToMcp } from '../schema-to-mcp';
import { createStructuredError, formatStructuredError } from '../errors';
import type { ResolvedApolloMcpOptions } from './options';

/** Caminho único do endpoint MCP (contracts G6 — mudança nisso é MAJOR). */
export const MCP_ENDPOINT_PATH = '/mcp';

/** Prefixo do envelope canônico usado para decidir o que pode ser exposto ao cliente. */
const CANONICAL_PREFIX = '[graphql-schema-to-mcp]';

/** Listener HTTP dedicado criado por uma instância do plugin (ciclo de vida isolado). */
export interface McpHttpListener {
  /** Bind da porta; falhas (ex.: EADDRINUSE) propagam para quem chamou. */
  listen(): Promise<void>;
  /** Para de aceitar conexões e fecha as ativas (drain do shutdown do Apollo). Idempotente. */
  drain(): Promise<void>;
  /** Encerra definitivamente o http.Server após o drain. Idempotente. */
  stop(): Promise<void>;
}

/** Envelope canônico como texto visível ao cliente (regra de segurança do contrato). */
function canonicalMessage(code: 'INVALID_INPUT' | 'EXECUTION_ERROR', message: string): string {
  return formatStructuredError(createStructuredError(code, message));
}

/** Responde um erro JSON-RPC em uma única linha estruturada, se os cabeçalhos ainda não foram enviados. */
function sendJsonRpcError(res: ServerResponse, status: number, visibleMessage: string): void {
  if (res.headersSent) return;
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(
    JSON.stringify({
      jsonrpc: '2.0',
      error: { code: -32603, message: visibleMessage },
    })
  );
}

/** Lê o corpo da requisição como Buffer único (vazio ⇒ `undefined`, sem sessão). */
async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/**
 * Cria o listener dedicado para UM schema (capturado no `serverWillStart` do Apollo).
 * O bind da porta acontece em `listen()`; as rotas e o ciclo de vida ficam prontas desde já.
 */
export function createMcpListener(
  options: ResolvedApolloMcpOptions,
  schema: GraphQLSchema
): McpHttpListener {
  const server = http.createServer((req, res) => {
    void handleRequest(req, res);
  });

  /** Serve um POST /mcp stateless; demais rotas seguem o contratos G6. */
  async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const pathname = (req.url ?? '/').split('?')[0];

    if (pathname !== MCP_ENDPOINT_PATH) {
      // Caminho desconhecido: não existe endpoint MCP além de /mcp (G6).
      res.writeHead(404);
      res.end();
      return;
    }

    if (req.method === 'GET' || req.method === 'DELETE') {
      // Stateless: sem sessão não há stream SSE — 405 conforme o transporte de referência.
      res.writeHead(405);
      res.end();
      return;
    }

    if (req.method !== 'POST') {
      res.writeHead(405);
      res.end();
      return;
    }

    try {
      const body = await readBody(req);

      // JSON malformado nunca chega ao transporte: erro estruturado canônico direto (SC-004).
      let parsedBody: unknown;
      if (body.length > 0) {
        try {
          parsedBody = JSON.parse(body.toString('utf8'));
        } catch {
          sendJsonRpcError(
            res,
            400,
            canonicalMessage('INVALID_INPUT', 'corpo da requisição MCP não é um JSON válido')
          );
          return;
        }
      }

      // Feature 005 (research D2/D6): a factory de contexto — quando declarada — é computada
      // UMA vez por requisição HTTP aceita em POST /mcp, após os guardas de rota/método e a
      // validação do corpo, e ANTES da criação do transporte/McpServer da troca. O resultado
      // (aguardado: cobre valor síncrono e Promise — data-model § "Fluxo de dados") fica na
      // closure deste request e viaja para os resolvers através do schemaToMcp existente:
      // isolamento estrutural entre requisições concorrentes (G-C2) e zero recomputação por
      // operação/artefato (G-C1). Omissão ⇒ undefined = comportamento pré-feature (G-C3).
      let contextValue: unknown;
      if (options.context) {
        try {
          contextValue = await options.context(req);
        } catch {
          // G-C5/FR-005: a falha da factory — sync ou async, qualquer conteúdo que ela carregue
          // (tokens são o caso de uso típico) — nunca chega ao cliente nem aos logs. O envelope
          // canônico abaixo usa mensagem FIXA e determinística; como começa com o prefixo canônico,
          // o catch externo o repassa verbatim sem qualquer internals adicionais.
          throw new Error(canonicalMessage('EXECUTION_ERROR', 'falha ao computar o contexto da requisição MCP'));
        }
      }

      // Padrão stateless por request (research D4): transporte e servidor MCP novos aqui,
      // fechados quando a resposta termina — nenhum estado entre requests.
      const transport = new NodeStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });

      res.on('close', () => {
        void transport.close();
      });

      const mcpServer = new McpServer({
        name: options.serverName,
        version: options.serverVersion,
      });
      // Reutilização integral do mapeamento (G2): nenhuma regra própria de schema→MCP.
      // Feature 005 (G-C6): o contexto opcional da troca é o único delta — nada mais muda aqui.
      schemaToMcp({ schema, mcpServer, contextValue });

      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, parsedBody);
    } catch (error) {
      // G5: só texto canônico (ou mensagem genérica) chega ao cliente — internals nunca vazam.
      const raw = error instanceof Error ? error.message : String(error);
      const visibleMessage = raw.startsWith(CANONICAL_PREFIX)
        ? raw
        : canonicalMessage('EXECUTION_ERROR', 'falha interna ao processar a requisição MCP');
      console.error('[apollo-mcp] falha ao processar request MCP:', visibleMessage);
      sendJsonRpcError(res, 500, visibleMessage);
    }
  }

  /** Bind da porta; rejeita com o erro do Node (ex.: EADDRINUSE) para a fábrica decidir. */
  function listen(): Promise<void> {
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(options.port, () => {
        server.removeListener('error', reject);
        resolve();
      });
    });
  }

  /** Promessa única de encerramento — base da idempotência de drain/stop (data-model § 3). */
  let closing: Promise<void> | undefined;

  function closeServer(): Promise<void> {
    if (!closing) {
      closing = new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
      // Fecha keep-alive pendentes para o close completar sem esperar requests eternos.
      server.closeAllConnections();
    }
    return closing;
  }

  return Object.freeze({
    listen,
    drain: closeServer,
    stop: async () => {
      await closeServer();
    },
  });
}
