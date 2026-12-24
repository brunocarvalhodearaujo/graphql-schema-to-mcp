/**
 * Testes da fábrica do plugin Apollo e do endpoint MCP (T006 — US1).
 * Fonte de verdade: contracts/apollo-plugin.md (G1–G7), spec.md US1 (cenários 1–3, SC-001/SC-004),
 * data-model.md § 2/§ 4 e research D4/D5. Nenhum import de `@apollo/server` aqui: a fábrica é
 * estrutural (o service fake `{ schema }` reproduz o GraphQLServerContext do Apollo — campo único).
 * Padrão stateless por request replicado de examples/express-http/server.ts (research D4).
 */

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { InMemoryTransport, McpServer } from '@modelcontextprotocol/server';
import { buildSchema, GraphQLSchema } from 'graphql';
import net from 'node:net';
import { apolloMcpPlugin } from './plugin';
import { schemaToMcp } from '../index';

/** Schema fictício simples (uma Query e uma Mutation) — mesmo formato dos testes do 001. */
const TEST_SDL = `
type Todo { id: ID! title: String! completed: Boolean! }
type Query {
  """Retorna uma saudação personalizada."""
  greet(name: String!): String!
  todo(id: ID!): Todo
}
type Mutation { createTodo(title: String!, completed: Boolean = false): Todo }
`;

/** Constrói o schema de teste com um resolver funcional para `greet` (execução real). */
function buildTestSchema(): GraphQLSchema {
  const schema = buildSchema(TEST_SDL);
  const query = schema.getQueryType();
  if (!query) throw new Error('schema de teste sem Query');
  query.getFields().greet.resolve = (_source, args) => `Olá, ${String(args.name)}!`;
  return schema;
}

/** Portas determinísticas e crescentes — execução sequencial (jest --runInBand). */
let nextPort = 34100;
function pickPort(): number {
  return ++nextPort;
}

/** Conecta um cliente MCP streamable ao endpoint /mcp do listener ativo na porta dada. */
async function connectMcpClient(port: number): Promise<Client> {
  const client = new Client({ name: 'plugin-test-client', version: '0.0.1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
  return client;
}

/** Lista tools via cliente MCP direto sobre schemaToMcp (termo de comparação da paridade). */
async function directToolListing(schema: GraphQLSchema): Promise<Array<{ name: string; description?: string }>> {
  const mcpServer = new McpServer({ name: 'direct-comparison', version: '0.0.1' });
  schemaToMcp({ schema, mcpServer });
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
  await mcpServer.connect(serverTransport);
  const client = new Client({ name: 'direct-client', version: '0.0.1' });
  await client.connect(clientTransport);
  try {
    const { tools } = await client.listTools();
    return tools
      .map((tool) => ({ name: tool.name, ...(tool.description ? { description: tool.description } : {}) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } finally {
    await client.close().catch(() => undefined);
  }
}

/** Aguarda a porta aceitar conexões TCP (o listen é síncrono dentro do listener). */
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

describe('apolloMcpPlugin — G1 opt-in total (contracts/apollo-plugin.md)', () => {
  it('chamar a fábrica sem registrar não abre porta nem cria listener', async () => {
    const port = pickPort();
    // A fábrica validada retorna o objeto estrutural; nenhum efeito colateral até serverWillStart.
    const plugin = apolloMcpPlugin({ port });
    expect(typeof plugin.serverWillStart).toBe('function');

    // Prova de ausência de efeito: a porta escolhida continua livre para qualquer processo.
    expect(await portIsReachable(port)).toBe(false);
  });

  it('opções inválidas lançam erro canônico SCHEMA_ERROR de forma síncrona na fábrica (research D5)', () => {
    expect(() => apolloMcpPlugin({ port: 0 })).toThrow(/\[graphql-schema-to-mcp\] SCHEMA_ERROR:/);
    expect(() => apolloMcpPlugin({ serverName: '' })).toThrow(
      /\[graphql-schema-to-mcp\] SCHEMA_ERROR: .+ \| field=serverName/
    );
  });

  it('schema inválido recebido no service rejeita serverWillStart com envelope canônico (sem vazar internals)', async () => {
    const plugin = apolloMcpPlugin({ port: pickPort() });
    await expect(
      plugin.serverWillStart({ schema: 'não-um-schema' as never })
    ).rejects.toThrow(/\[graphql-schema-to-mcp\] SCHEMA_ERROR:/);
  });
});

describe('apolloMcpPlugin — US1 descoberta e execução (SC-001/SC-004)', () => {
  it('serverWillStart abre o listener na porta configurada e devolve handlers de shutdown', async () => {
    const port = pickPort();
    const plugin = apolloMcpPlugin({ port });
    const handlers = await plugin.serverWillStart({ schema: buildTestSchema() });

    expect(typeof handlers.drainServer).toBe('function');
    expect(typeof handlers.serverWillStop).toBe('function');
    expect(await portIsReachable(port)).toBe(true);

    // Limpeza ao final de cada teste.
    await handlers.serverWillStop();
  });

  it('tools/resources expostas via /mcp têm paridade 1:1 com schemaToMcp direto no mesmo schema', async () => {
    const port = pickPort();
    const schema = buildTestSchema();
    const plugin = apolloMcpPlugin({ port });
    const handlers = await plugin.serverWillStart({ schema });

    const directTools = await directToolListing(schema);

    const client = await connectMcpClient(port);
    try {
      const { tools } = await client.listTools();
      const exposedTools = tools
        .map((tool) => ({ name: tool.name, ...(tool.description ? { description: tool.description } : {}) }))
        .sort((a, b) => a.name.localeCompare(b.name));

      // SC-001: mesmas ferramentas, descrições e contrato — paridade exata.
      expect(exposedTools).toEqual(directTools);
      expect(exposedTools.length).toBeGreaterThan(0);

      const directResources = await listDirectResources(schema);
      const { resources } = await client.listResources();
      const exposedResources = (resources ?? [])
        .map((resource) => ({ uri: resource.uri, name: resource.name }))
        .sort((a, b) => a.uri.localeCompare(b.uri));
      expect(exposedResources).toEqual(directResources);
    } finally {
      await client.close().catch(() => undefined);
      await handlers.serverWillStop();
    }
  });

  it('tool chamada com entrada válida retorna o payload padrão MCP sem internals do host', async () => {
    const port = pickPort();
    const plugin = apolloMcpPlugin({ port });
    const handlers = await plugin.serverWillStart({ schema: buildTestSchema() });

    const client = await connectMcpClient(port);
    try {
      const res = await client.callTool({ name: 'greet', arguments: { name: 'Mundo' } });
      expect(res.isError).toBeFalsy();
      const firstBlock = (res.content as Array<{ type: string; text: string }>)[0];
      const payload = JSON.parse(firstBlock.text) as { greet?: unknown };
      expect(payload.greet).toBe('Olá, Mundo!');
    } finally {
      await client.close().catch(() => undefined);
      await handlers.serverWillStop();
    }
  });

  it('entrada inválida (argumento obrigatório ausente) produz envelope canônico legível ao cliente', async () => {
    const port = pickPort();
    const plugin = apolloMcpPlugin({ port });
    const handlers = await plugin.serverWillStart({ schema: buildTestSchema() });

    const client = await connectMcpClient(port);
    try {
      const res = await client.callTool({ name: 'create-todo', arguments: {} });
      expect(res.isError).toBe(true);
      const firstBlock = (res.content as Array<{ type: string; text: string }>)[0];
      // SC-004: envelope canônico em uma linha, com field apontando o argumento.
      expect(firstBlock.text).toMatch(/^\[graphql-schema-to-mcp\] INVALID_INPUT: .+ \| field=title$/);
      expect(firstBlock.text.includes('\n')).toBe(false);
    } finally {
      await client.close().catch(() => undefined);
      await handlers.serverWillStop();
    }
  });

  it('modo stateless: resposta POST /mcp não carrega cabeçalho Mcp-Session-Id', async () => {
    const port = pickPort();
    const plugin = apolloMcpPlugin({ port });
    const handlers = await plugin.serverWillStart({ schema: buildTestSchema() });

    try {
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        // Negociação de conteúdo exigida pelo Streamable HTTP (o cliente real do SDK envia):
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { result?: { tools?: unknown[] } };
      expect(Array.isArray(body.result?.tools)).toBe(true);
      // Stateless por request (data-model § 3): sem sessão declarada pelo servidor.
      expect(res.headers.get('mcp-session-id')).toBeNull();
    } finally {
      await handlers.serverWillStop();
    }
  });

  it('rotas fora de POST /mcp não expõem o endpoint MCP (G6): GET/DELETE 405, caminho desconhecido 404', async () => {
    const port = pickPort();
    const plugin = apolloMcpPlugin({ port });
    const handlers = await plugin.serverWillStart({ schema: buildTestSchema() });

    try {
      const getUrl = await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'GET' });
      expect(getUrl.status).toBe(405);

      const deleteUrl = await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'DELETE' });
      expect(deleteUrl.status).toBe(405);

      const unknownPath = await fetch(`http://127.0.0.1:${port}/graphql`, { method: 'POST' });
      expect(unknownPath.status).toBe(404);
    } finally {
      await handlers.serverWillStop();
    }
  });

  it('corpo JSON malformado no POST /mcp responde erro estruturado canônico (SC-004)', async () => {
    const port = pickPort();
    const plugin = apolloMcpPlugin({ port });
    const handlers = await plugin.serverWillStart({ schema: buildTestSchema() });

    try {
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{isso-não-é-json',
      });
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error?: { message?: string } };
      expect(body.error?.message ?? '').toMatch(/^\[graphql-schema-to-mcp\] INVALID_INPUT:/);
    } finally {
      await handlers.serverWillStop();
    }
  });
});

/** Lista resources via cliente MCP direto (termo de comparação da paridade). */
async function listDirectResources(
  schema: GraphQLSchema
): Promise<Array<{ uri: string; name: string }>> {
  const mcpServer = new McpServer({ name: 'direct-resources', version: '0.0.1' });
  schemaToMcp({ schema, mcpServer });
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
  await mcpServer.connect(serverTransport);
  const client = new Client({ name: 'direct-resources-client', version: '0.0.1' });
  await client.connect(clientTransport);
  try {
    const { resources } = await client.listResources();
    return (resources ?? [])
      .map((resource) => ({ uri: resource.uri, name: resource.name }))
      .sort((a, b) => a.uri.localeCompare(b.uri));
  } finally {
    await client.close().catch(() => undefined);
  }
}


