/**
 * História: Express + Streamable HTTP (stateless).
 *
 * Servidor MCP sobre `node:http` via Express, no padrão de referência dos pacotes MCP 2.x
 * (`NodeStreamableHTTPServerTransport` de `@modelcontextprotocol/node`, wrapper fino sobre o
 * transporte web-standard — mesmas opções do `StreamableHTTPServerTransport` v1 — com
 * `sessionIdGenerator: undefined`): cada POST em
 * `/mcp` cria um transport NOVO e o fecha quando a resposta termina — nenhum estado é
 * mantido entre requests (escala horizontal sem sticky sessions). `enableJsonResponse`
 * faz o servidor responder JSON direto em vez de abrir stream SSE.
 *
 * Executar: `npm run example:http:server` (porta padrão 3000; ajuste com PORT).
 */

import { McpServer } from '@modelcontextprotocol/server'
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node'
import type { Request, Response } from 'express'
import express from 'express'
import { schemaToMcp } from '../../src'
import { buildDemoSchema } from '../shared/demo-schema'

const PORT = Number(process.env.PORT ?? 3000);

// Schema construído uma única vez; o estado de aplicação (lista de todos) vive no
// módulo compartilhado e sobrevive entre requests — "stateless" aqui se refere ao
// transporte/sessão MCP, não aos dados da aplicação.
const schema = buildDemoSchema();

/** Cria um servidor MCP novo para atender UM request (transportes nunca são reaproveitados). */
function createMcpServer(): McpServer {
  const mcpServer = new McpServer({ name: 'graphql-schema-to-mcp-express-http', version: '1.0.0' });
  schemaToMcp({ schema, mcpServer });
  return mcpServer;
}

const app = express();
app.use(express.json());

app.post('/mcp', (req: Request, res: Response) => {
  void (async () => {
    const transport = new NodeStreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // modo stateless — sem cabeçalho Mcp-Session-Id
      enableJsonResponse: true,
    });

    // Libera recursos quando a resposta fecha; o transporte pode ser reutilizado pelo
    // próximo request só se um novo for criado (padrão: um por request).
    res.on('close', () => {
      void transport.close();
    });

    const mcpServer = createMcpServer();
    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, req.body);
  })().catch((error: unknown) => {
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' } });
    }
    console.error('[express-http] falha ao processar request MCP:', String(error));
  });
});

// Stateless: sem sessão não há stream SSE para GET/DELETE — 405 conforme o transporte.
app.get('/mcp', (_req: Request, res: Response) => {
  res.status(405).end();
});
app.delete('/mcp', (_req: Request, res: Response) => {
  res.status(405).end();
});

app.listen(PORT, () => {
  console.log(`[express-http] servidor MCP em http://127.0.0.1:${PORT}/mcp (stateless)`);
});
