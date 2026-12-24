/**
 * Testes de ciclo de vida do plugin Apollo (T010 — US2).
 * Fonte de verdade: spec.md US2 (cenários 1–3, SC-003), contracts/apollo-plugin.md G4/G5/G6,
 * data-model.md § 2/§ 3 e research D6. Mesma estratégia dos testes de US1: fábrica real +
 * service fake `{ schema }` + clientes MCP streamable reais sobre a porta dedicada.
 */

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import { buildSchema, GraphQLSchema } from 'graphql';
import http from 'node:http';
import net from 'node:net';
import { apolloMcpPlugin } from './plugin';

/** Schema fictício simples — o mesmo usado nos testes de US1 (paridade entre arquivos). */
const TEST_SDL = `
type Todo { id: ID! title: String! completed: Boolean! }
type Query { greet(name: String!): String! todo(id: ID!): Todo }
type Mutation { createTodo(title: String!, completed: Boolean = false): Todo }
`;

function buildTestSchema(): GraphQLSchema {
  const schema = buildSchema(TEST_SDL);
  const query = schema.getQueryType();
  if (!query) throw new Error('schema de teste sem Query');
  query.getFields().greet.resolve = (_source, args) => `Olá, ${String(args.name)}!`;
  return schema;
}

/** Portas determinísticas e crescentes — execução sequencial (jest --runInBand). */
let nextPort = 34200;
function pickPort(): number {
  return ++nextPort;
}

async function connectMcpClient(port: number): Promise<Client> {
  const client = new Client({ name: 'lifecycle-test-client', version: '0.0.1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
  return client;
}

/** Nomes de tools via cliente MCP streamable — termômetro de descoberta do lifecycle. */
async function listToolNames(port: number): Promise<string[]> {
  // Retry único em erro de conexão: após restart na MESMA porta (cenário SC-003), o pool
  // keep-alive do fetch global pode reutilizar um socket da sessão anterior que o servidor já
  // destruiu no shutdown. Clientes MCP reais também reintentam conexões; isso não esconde bug
  // de descoberta — a segunda tentativa sempre abre socket novo.
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const client = await connectMcpClient(port);
      try {
        const { tools } = await client.listTools();
        return tools.map((tool) => tool.name).sort();
      } finally {
        await client.close().catch(() => undefined);
      }
    } catch (error) {
      lastError = error;
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw lastError;
}

/** Prova de ausência/presença de bind TCP na porta (shutdown libera recursos — SC-003). */
function portIsReachable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });
}

describe('apolloMcpPlugin — ciclo de vida (US2, SC-003)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('(a) shutdown libera a porta imediatamente e ela é reutilizável no mesmo processo', async () => {
    const port = pickPort();
    const handlers = await apolloMcpPlugin({ port }).serverWillStart({ schema: buildTestSchema() });

    expect(await portIsReachable(port)).toBe(true);
    await handlers.serverWillStop();
    expect(await portIsReachable(port)).toBe(false);

    // Reuso imediato (data-model § 3 / contracts G4): novo ciclo na MESMA porta funciona.
    const restarted = await apolloMcpPlugin({ port }).serverWillStart({ schema: buildTestSchema() });
    expect(await portIsReachable(port)).toBe(true);
    await restarted.serverWillStop();
    expect(await portIsReachable(port)).toBe(false);
  });

  it('(b) drainServer/serverWillStop são idempotentes — chamados repetidamente não lançam', async () => {
    const handlers = await apolloMcpPlugin({ port: pickPort() }).serverWillStart({
      schema: buildTestSchema(),
    });

    // Repetir cada handler (inclusive na ordem inversa: stop antes do drain) sem exceção.
    await expect(handlers.drainServer()).resolves.toBeUndefined();
    await handlers.drainServer();
    await handlers.drainServer();
    await expect(handlers.serverWillStop()).resolves.toBeUndefined();
    await handlers.serverWillStop();
  });

  it('(c) reinicialização com o mesmo schema produz descoberta idêntica, sem duplicação', async () => {
    const port = pickPort();
    const first = await apolloMcpPlugin({ port }).serverWillStart({ schema: buildTestSchema() });
    const before = await listToolNames(port);
    expect(before.length).toBeGreaterThan(0);
    await first.serverWillStop();

    const second = await apolloMcpPlugin({ port }).serverWillStart({ schema: buildTestSchema() });
    const after = await listToolNames(port);

    // SC-003 parcial: mesmo conjunto, mesma cardinalidade (estado stateless por request/G3).
    expect(after).toEqual(before);
    expect(new Set(after).size).toBe(after.length);
    await second.serverWillStop();
  });

  it('rotas não-POST em /mcp seguem o transporte de referência: PUT → 405 (G6)', async () => {
    const port = pickPort();
    const handlers = await apolloMcpPlugin({ port }).serverWillStart({ schema: buildTestSchema() });

    try {
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'PUT' });
      expect(res.status).toBe(405);
    } finally {
      await handlers.serverWillStop();
    }
  });

  it('(d/G5) falha interna do transporte vira EXECUTION_ERROR canônico sem vazar internals', async () => {
    const port = pickPort();
    const handlers = await apolloMcpPlugin({ port }).serverWillStart({ schema: buildTestSchema() });

    // Simula a falha mais provável em runtime: o transporte rejeitando durante o serve.
    jest.spyOn(NodeStreamableHTTPServerTransport.prototype, 'handleRequest').mockRejectedValue(
      new Error('segredo-interno /Users/alguem/dev/caminho — nunca ao cliente')
    );

    try {
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      expect(res.status).toBe(500);
      const body = (await res.json()) as { error?: { message?: string } };
      const message = body.error?.message ?? '';
      // Envelope canônico de uma linha; mensagem interna substituída por texto genérico.
      expect(message).toMatch(/^\[graphql-schema-to-mcp\] EXECUTION_ERROR: /);
      expect(message.includes('\n')).toBe(false);
      expect(message.includes('segredo-interno')).toBe(false);
      expect(message.includes('/Users/')).toBe(false);
    } finally {
      await handlers.serverWillStop();
    }
  });

  it('(d2/G5) erro já em envelope canônico atravessa sem reescrita (pass-through honesto)', async () => {
    const port = pickPort();
    const handlers = await apolloMcpPlugin({ port }).serverWillStart({ schema: buildTestSchema() });
    const canonical = '[graphql-schema-to-mcp] SCHEMA_ERROR: schema corrompido (detalhe técnico)';

    jest.spyOn(NodeStreamableHTTPServerTransport.prototype, 'handleRequest').mockRejectedValue(
      new Error(canonical)
    );

    try {
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      expect(res.status).toBe(500);
      const body = (await res.json()) as { error?: { message?: string } };
      // Pass-through: o texto canônico original permanece íntegro para o cliente.
      expect(body.error?.message).toBe(canonical);
    } finally {
      await handlers.serverWillStop();
    }
  });

  it('(d3/G5) rejeição não-Error (valor opaco) também vira EXECUTION_ERROR genérico', async () => {
    const port = pickPort();
    const handlers = await apolloMcpPlugin({ port }).serverWillStart({ schema: buildTestSchema() });

    jest.spyOn(NodeStreamableHTTPServerTransport.prototype, 'handleRequest').mockRejectedValue(
      'valor-opaco-sem-contexto'
    );

    try {
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      expect(res.status).toBe(500);
      const body = (await res.json()) as { error?: { message?: string } };
      const message = body.error?.message ?? '';
      expect(message).toMatch(/^\[graphql-schema-to-mcp\] EXECUTION_ERROR: /);
      expect(message.includes('valor-opaco-sem-contexto')).toBe(false);
    } finally {
      await handlers.serverWillStop();
    }
  });

  it('(E1) porta já em uso: segunda instância rejeita com diagnóstico canônico EADDRINUSE', async () => {
    const port = pickPort();
    const first = await apolloMcpPlugin({ port }).serverWillStart({ schema: buildTestSchema() });

    try {
      // Segunda fábrica na MESMA porta (registro duplicado de listeners — caso do analyze F/E1):
      // falha cedo e legível em vez de startup silenciosamente quebrado.
      await expect(
        apolloMcpPlugin({ port }).serverWillStart({ schema: buildTestSchema() })
      ).rejects.toThrow(/\[graphql-schema-to-mcp\] SCHEMA_ERROR: .*(EADDRINUSE|porta)/);
    } finally {
      await first.serverWillStop();
      expect(await portIsReachable(port)).toBe(false);
    }
  });

  it('(f) falha de bind sem código Node ainda produz mensagem canônica sem internals crus', async () => {
    const port = pickPort();

    // Espia o prototype (qualquer instância HttpServer criada dentro do listener): emite um
    // erro SEM `code`, exercitando o fallback de diagnóstico da fábrica.
    const proto = http.Server.prototype as unknown as {
      listen: (...args: unknown[]) => void;
    };
    jest.spyOn(proto, 'listen').mockImplementation(function (this: unknown) {
      (this as http.Server).emit('error', new Error('falha crua de bind sem code'));
    });

    await expect(
      apolloMcpPlugin({ port }).serverWillStart({ schema: buildTestSchema() })
    ).rejects.toThrow(/\[graphql-schema-to-mcp\] SCHEMA_ERROR: .*falha ao vincular a porta/);
  });

  it('(e/G4) duas instâncias mantêm ciclos isolados em portas distintas', async () => {
    const portA = pickPort();
    const portB = pickPort();

    const instanceA = await apolloMcpPlugin({ port: portA }).serverWillStart({ schema: buildTestSchema() });
    const instanceB = await apolloMcpPlugin({ port: portB }).serverWillStart({ schema: buildTestSchema() });

    try {
      expect(await portIsReachable(portA)).toBe(true);
      expect(await portIsReachable(portB)).toBe(true);

      // Descoberta independente em cada listener (sem estado compartilhado — research D6).
      const toolsA = await listToolNames(portA);
      const toolsB = await listToolNames(portB);
      expect(toolsA).toEqual(toolsB);

      // Shutdown de A não afeta B; B continua servindo até seu próprio stop.
      await instanceA.serverWillStop();
      expect(await portIsReachable(portA)).toBe(false);
      const res = await fetch(`http://127.0.0.1:${portB}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      expect(res.status).toBe(200);
    } finally {
      await instanceB.serverWillStop();
    }
  });
});

// __APPENDHERE__