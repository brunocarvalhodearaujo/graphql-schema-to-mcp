/**
 * Testes da fábrica do plugin Apollo e do endpoint MCP — contrato 006-external-httpserver
 * (migração SC-004 de T004; extensão com os casos QUE FALHAM da US1 em T005).
 * Fonte de verdade: contracts/external-httpserver-plugin.md (G1–G6), spec.md US1, data-model.md
 * § 2/§ 4 e research D1/D4/D5. Após a revisão de D2 (commit 007d3a0) o plugin é tipado com
 * `ApolloServerPlugin` do pacote; os testes usam imports SOMENTE DE TIPO (apagados em runtime) e
 * um service fake estrutural — nunca tipos de `@apollo/server` aqui (TS2719: graphql@17 expõe duas
 * árvores de declaração). O modo externo inverte a posse: o TESTE é o chamador que cria E vincula
 * o `http.Server`; o plugin apenas anexa — asserções de bind viram requisições reais ao servidor
 * fornecido (T004), e `listen()`/`close()` do chamador nunca são tocados pelo produto.
 */

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { InMemoryTransport, McpServer } from '@modelcontextprotocol/server'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { buildSchema, GraphQLSchema } from 'graphql'
import { apolloMcpPlugin, type ApolloServerPluginLike } from './plugin'
import { schemaToMcp } from '../index'

/** Schema fictício simples (uma Query e uma Mutation) — mesmo formato dos testes do 001. */
const TEST_SDL = `
type Todo { id: ID! title: String! completed: Boolean! }
type Query {
  """Retorna uma saudação personalizada."""
  greet(name: String!): String!
  todo(id: ID!): Todo
}
type Mutation { createTodo(title: String!, completed: Boolean = false): Todo }
`

/** Constrói o schema de teste com um resolver funcional para `greet` (execução real). */
function buildTestSchema (): GraphQLSchema {
  const schema = buildSchema(TEST_SDL)
  const query = schema.getQueryType()
  if (query == null) {
    throw new Error('schema de teste sem Query')
  }
  query.getFields().greet.resolve = (_source, args) => `Olá, ${String(args.name)}!`
  return schema
}

/**
 * Handlers garantidos: o tipo real do pacote declara drainServer/serverWillStop como OPCIONAIS;
 * a fábrica os devolve sempre — startListeners() pinna a presença em runtime e devolve esta forma
 * estrutural local (sem importar tipos de `@apollo/server` nos testes).
 */
interface ShutdownHandlers { drainServer: () => Promise<void>, serverWillStop: () => Promise<void> }

/**
 * Escape hatch de tipo para testes dos caminhos vermelhos (TDD vermelho por design): shapes
 * inválidos intencionais alimentam a fábrica via este helper. O cast vive aqui uma única vez —
 * asserções `as` em object literals são proibidas pelo Standard Style
 * (@typescript-eslint/consistent-type-assertions); Princípio V exige documentar o override.
 */
const invalid = (options: unknown): never => options as never

/**
 * Service fake estrutural: o plugin lê apenas `schema` e `logger.info`. Os campos extras
 * (cache/apollo/startedInBackground) existem porque o tipo real exigiria todos — como nenhum é
 * tocado, stubs jest.fn() bastam. O cast `as never` na fronteira de serverWillStart isola as duas
 * árvores de tipos do graphql sem narração de tipo cruzada.
 */
function fakeService (schema: unknown): Record<string, unknown> {
  return {
    schema,
    logger: Object.assign(() => undefined, {
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn()
    }),
    cache: { get: jest.fn(), set: jest.fn(), delete: jest.fn() },
    apollo: {},
    startedInBackground: false
  }
}

/** Inicia o ciclo via serverWillStart (opcional no tipo do pacote) e valida os handlers. */
async function startListeners (plugin: ApolloServerPluginLike, schema: unknown): Promise<ShutdownHandlers> {
  const willStart = plugin.serverWillStart
  if (typeof willStart !== 'function') {
    throw new Error('plugin sem serverWillStart — handlers de shutdown indisponíveis')
  }
  const listeners = (await willStart(fakeService(schema) as never)) as unknown as ShutdownHandlers
  if (typeof listeners?.drainServer !== 'function' || typeof listeners?.serverWillStop !== 'function') {
    throw new Error('serverWillStart não devolveu handlers de shutdown (drainServer/serverWillStop)')
  }
  return listeners
}

/**
 * Servidor HTTP real JÁ VINCULADO em porta efêmera — o chamador (teste) é dono do bind, exatamente
 * como no modo externo o chamador é dono do ciclo de vida (FR-005). O plugin recebe a referência
 * validada e nunca vincula/fecha.
 */
async function listenServer (): Promise<{ server: http.Server, port: number }> {
  const server = http.createServer()
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject)
      resolve()
    })
  })
  return { server, port: (server.address() as AddressInfo).port }
}

/** Encerra o servidor do teste (keep-alives próprios são destruídos para o close completar). */
async function closeServer (server: http.Server): Promise<void> {
  server.closeAllConnections()
  await new Promise<void>((resolve) => {
    server.close(() => resolve())
  })
}

/** Conecta um cliente MCP streamable ao endpoint /mcp do servidor fornecido. */
async function connectMcpClient (port: number): Promise<Client> {
  const client = new Client({ name: 'plugin-test-client', version: '0.0.1' })
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)))
  return client
}

/** Lista tools via cliente MCP direto sobre schemaToMcp (termo de comparação da paridade). */
async function directToolListing (schema: GraphQLSchema): Promise<Array<{ name: string, description?: string }>> {
  const mcpServer = new McpServer({ name: 'direct-comparison', version: '0.0.1' })
  schemaToMcp({ schema, mcpServer })
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair()
  await mcpServer.connect(serverTransport)
  const client = new Client({ name: 'direct-client', version: '0.0.1' })
  await client.connect(clientTransport)
  try {
    const { tools } = await client.listTools()
    return tools
      .map((tool) => ({ name: tool.name, ...(typeof tool.description === 'string' ? { description: tool.description } : {}) }))
      .sort((a, b) => a.name.localeCompare(b.name))
  } finally {
    await client.close().catch(() => undefined)
  }
}

/** Lista resources via cliente MCP direto (termo de comparação da paridade). */
async function listDirectResources (
  schema: GraphQLSchema
): Promise<Array<{ uri: string, name: string }>> {
  const mcpServer = new McpServer({ name: 'direct-resources', version: '0.0.1' })
  schemaToMcp({ schema, mcpServer })
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair()
  await mcpServer.connect(serverTransport)
  const client = new Client({ name: 'direct-resources-client', version: '0.0.1' })
  await client.connect(clientTransport)
  try {
    const { resources } = await client.listResources()
    return (resources ?? [])
      .map((resource) => ({ uri: resource.uri, name: resource.name }))
      .sort((a, b) => a.uri.localeCompare(b.uri))
  } finally {
    await client.close().catch(() => undefined)
  }
}

describe('apolloMcpPlugin — G1 opt-in total (contracts/external-httpserver-plugin.md)', () => {
  it('chamar a fábrica sem registrar não toca o servidor do chamador (não abre porta nem cria listener)', async () => {
    // O modo externo não tem porta própria (FR-002): a prova de ausência de efeito é sobre o
    // servidor RECEBIDO — nada foi vinculado e nenhum listener foi instalado antes de serverWillStart.
    const server = http.createServer()
    try {
      const plugin = apolloMcpPlugin({ httpServer: server })
      expect(typeof plugin.serverWillStart).toBe('function')

      expect(server.listening).toBe(false)
      expect(server.listeners('request')).toHaveLength(0)
    } finally {
      server.close()
    }
  })

  it('opções inválidas lançam erro canônico SCHEMA_ERROR de forma síncrona na fábrica (research D5)', () => {
    // Campo removido presente em JS sem tipos ⇒ rejeição determinística com mensagem de migração.
    expect(() => apolloMcpPlugin(invalid({ port: 3001 }))).toThrow(/\[graphql-schema-to-mcp\] SCHEMA_ERROR:.+\| field=port/)
    // httpServer ausente/inválido ⇒ mesmo envelope, campo httpServer (ordem de D5 antes dos demais campos).
    expect(() => apolloMcpPlugin(invalid({ serverName: '' }))).toThrow(
      /\[graphql-schema-to-mcp\] SCHEMA_ERROR:.+\| field=httpServer/
    )
  })

  it('schema inválido recebido no service rejeita serverWillStart com envelope canônico (sem vazar internals)', async () => {
    const { server } = await listenServer()
    try {
      const plugin = apolloMcpPlugin({ httpServer: server })
      // A checagem de schema antecede a anexação: nenhum efeito colateral no servidor do chamador.
      const willStart = plugin.serverWillStart
      if (typeof willStart !== 'function') {
        throw new Error('plugin sem serverWillStart — rejeição de schema não exercitável')
      }
      await expect(
        willStart(fakeService('não-um-schema') as never)
      ).rejects.toThrow(/\[graphql-schema-to-mcp\] SCHEMA_ERROR:/)
      // Nenhuma anexação ocorreu: o servidor continua sem listeners 'request' além do padrão.
      expect(server.listeners('request')).toHaveLength(0)
    } finally {
      await closeServer(server)
    }
  })
})

describe('apolloMcpPlugin — US1 descoberta e execução no servidor do chamador (SC-001/SC-004)', () => {
  it('serverWillStart anexa /mcp ao servidor fornecido e devolve handlers de shutdown', async () => {
    const { server, port } = await listenServer()
    try {
      const plugin = apolloMcpPlugin({ httpServer: server })
      const handlers = await startListeners(plugin, buildTestSchema())

      expect(typeof handlers.drainServer).toBe('function')
      expect(typeof handlers.serverWillStop).toBe('function')

      // Substitui a asserção de bind da feature 004: prova real de que o endpoint responde ONDE O
      // CHAMADOR escolheu — sem nenhum listen() pelo plugin (a porta é a do teste, não a dele).
      const client = await connectMcpClient(port)
      try {
        const { tools } = await client.listTools()
        expect(Array.isArray(tools)).toBe(true)
        expect(tools.length).toBeGreaterThan(0)
      } finally {
        await client.close().catch(() => undefined)
      }

      // Limpeza ao final de cada teste.
      await handlers.serverWillStop()
    } finally {
      await closeServer(server)
    }
  })

  it('tools/resources expostas via /mcp têm paridade 1:1 com schemaToMcp direto no mesmo schema', async () => {
    const { server, port } = await listenServer()
    const schema = buildTestSchema()
    try {
      const plugin = apolloMcpPlugin({ httpServer: server })
      const handlers = await startListeners(plugin, schema)

      const directTools = await directToolListing(schema)

      const client = await connectMcpClient(port)
      try {
        const { tools } = await client.listTools()
        const exposedTools = tools
          .map((tool) => ({ name: tool.name, ...(typeof tool.description === 'string' ? { description: tool.description } : {}) }))
          .sort((a, b) => a.name.localeCompare(b.name))

        // SC-001: mesmas ferramentas, descrições e contrato — paridade exata.
        expect(exposedTools).toEqual(directTools)
        expect(exposedTools.length).toBeGreaterThan(0)

        const directResources = await listDirectResources(schema)
        const { resources } = await client.listResources()
        const exposedResources = (resources ?? [])
          .map((resource) => ({ uri: resource.uri, name: resource.name }))
          .sort((a, b) => a.uri.localeCompare(b.uri))
        expect(exposedResources).toEqual(directResources)
      } finally {
        await client.close().catch(() => undefined)
      }

      await handlers.serverWillStop()
    } finally {
      await closeServer(server)
    }
  })

  it('tool chamada com entrada válida retorna o payload padrão MCP sem internals do host', async () => {
    const { server, port } = await listenServer()
    try {
      const plugin = apolloMcpPlugin({ httpServer: server })
      const handlers = await startListeners(plugin, buildTestSchema())

      const client = await connectMcpClient(port)
      try {
        const res = await client.callTool({ name: 'greet', arguments: { name: 'Mundo' } })
        expect(res.isError).toBeFalsy()
        const firstBlock = (res.content as Array<{ type: string, text: string }>)[0]
        const payload = JSON.parse(firstBlock.text) as { greet?: unknown }
        expect(payload.greet).toBe('Olá, Mundo!')
      } finally {
        await client.close().catch(() => undefined)
      }

      await handlers.serverWillStop()
    } finally {
      await closeServer(server)
    }
  })

  it('entrada inválida (argumento obrigatório ausente) produz envelope canônico legível ao cliente', async () => {
    const { server, port } = await listenServer()
    try {
      const plugin = apolloMcpPlugin({ httpServer: server })
      const handlers = await startListeners(plugin, buildTestSchema())

      const client = await connectMcpClient(port)
      try {
        const res = await client.callTool({ name: 'create-todo', arguments: {} })
        expect(res.isError).toBe(true)
        const firstBlock = (res.content as Array<{ type: string, text: string }>)[0]
        // SC-004: envelope canônico em uma linha, com field apontando o argumento.
        expect(firstBlock.text).toMatch(/^\[graphql-schema-to-mcp\] INVALID_INPUT: .+ \| field=title$/)
        expect(firstBlock.text.includes('\n')).toBe(false)
      } finally {
        await client.close().catch(() => undefined)
      }

      await handlers.serverWillStop()
    } finally {
      await closeServer(server)
    }
  })

  it('modo stateless: resposta POST /mcp não carrega cabeçalho Mcp-Session-Id', async () => {
    const { server, port } = await listenServer()
    try {
      const plugin = apolloMcpPlugin({ httpServer: server })
      const handlers = await startListeners(plugin, buildTestSchema())

      const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        // Negociação de conteúdo exigida pelo Streamable HTTP (o cliente real do SDK envia):
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
      })
      expect(res.status).toBe(200)
      const body = (await res.json()) as { result?: { tools?: unknown[] } }
      expect(Array.isArray(body.result?.tools)).toBe(true)
      // Stateless por request (data-model § 3): sem sessão declarada pelo servidor.
      expect(res.headers.get('mcp-session-id')).toBeNull()

      await handlers.serverWillStop()
    } finally {
      await closeServer(server)
    }
  })

  it('rotas fora de POST /mcp pertencem ao chamador (G6): GET/DELETE em /mcp seguem 405; demais rotas repassam aos listeners capturados', async () => {
    // No modo externo o caminho não-/mcp NÃO é decisão do plugin: é replay ordenado dos listeners
    // capturados na anexação (D1). Aqui o teste é o chamador — registra um handler próprio que
    // responde 404 para /graphql e prova que o dispatcher não o suprime, enquanto /mcp continua
    // sendo exclusivo do endpoint MCP (GET/DELETE ⇒ 405, contrato 004 G6 herdado).
    const { server, port } = await listenServer()
    server.on('request', (req, res) => {
      if ((req.url ?? '').startsWith('/graphql')) {
        res.writeHead(404)
        res.end('rota do chamador')
        return
      }
      // Qualquer outra rota fora de /mcp cai no handler do chamador também.
      res.writeHead(500)
      res.end('não deveria chegar aqui neste teste')
    })

    try {
      const plugin = apolloMcpPlugin({ httpServer: server })
      const handlers = await startListeners(plugin, buildTestSchema())

      const getUrl = await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'GET' })
      expect(getUrl.status).toBe(405)

      const deleteUrl = await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'DELETE' })
      expect(deleteUrl.status).toBe(405)

      const unknownPath = await fetch(`http://127.0.0.1:${port}/graphql`, { method: 'POST' })
      expect(unknownPath.status).toBe(404)
      // O corpo prova que a resposta veio do listener capturado DO CHAMADOR, não do plugin.
      expect(await unknownPath.text()).toBe('rota do chamador')

      await handlers.serverWillStop()
    } finally {
      await closeServer(server)
    }
  })

  it('corpo JSON malformado no POST /mcp responde erro estruturado canônico (SC-004)', async () => {
    const { server, port } = await listenServer()
    try {
      const plugin = apolloMcpPlugin({ httpServer: server })
      const handlers = await startListeners(plugin, buildTestSchema())

      const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{isso-não-é-json'
      })
      expect(res.status).toBe(400)
      const body = (await res.json()) as { error?: { message?: string } }
      expect(body.error?.message ?? '').toMatch(/^\[graphql-schema-to-mcp\] INVALID_INPUT:/)

      await handlers.serverWillStop()
    } finally {
      await closeServer(server)
    }
  })
})
