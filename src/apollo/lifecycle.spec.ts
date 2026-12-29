/**
 * Testes de ciclo de vida do plugin Apollo — contrato 006-external-httpserver.
 * Migração SC-004 (T004): as construções `{ port }` viraram `{ httpServer }` com servidor real
 * criado E vinculado pelo chamador (o teste), e as asserções de bind TCP viram requisições reais.
 * Os cenários que dependiam do listener dedicado (liberação/reuso de porta, EADDRINUSE, falha de
 * bind) deixaram de existir por design — nenhum caminho do produto vincula porta (FR-006); o
 * conflito determinístico equivalente (segunda anexação no MESMO servidor) entra na US1/T005–T006
 * em plugin.spec.ts, e a semântica de drain gracioso completa na US3/T009–T010. O que permanece
 * aqui é o ciclo de vida que sobrevive à mudança de posse: idempotência de handlers, pass-through
 * de métodos/erros (G5/G6) e isolamento entre instâncias.
 * Fonte de verdade: contracts/external-httpserver-plugin.md G4–G6, data-model.md § 2/§ 3,
 * research D1/D4/D6. Service fake estrutural (sem tipos de `@apollo/server` — TS2719).
 */

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node'
import { buildSchema, GraphQLSchema } from 'graphql'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { apolloMcpPlugin, type ApolloServerPluginLike } from './plugin'

/** Schema fictício simples — o mesmo usado nos testes de US1 (paridade entre arquivos). */
const TEST_SDL = `
type Todo { id: ID! title: String! completed: Boolean! }
type Query { greet(name: String!): String! todo(id: ID!): Todo }
type Mutation { createTodo(title: String!, completed: Boolean = false): Todo }
`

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
 * Service fake estrutural: o plugin lê apenas `schema` e `logger.info`. Os campos extras existem
 * porque o tipo real exigiria todos — como nenhum é tocado, stubs jest.fn() bastam. O cast
 * `as never` na fronteira de serverWillStart isola as duas árvores de tipos do graphql sem
 * narração de tipo cruzada.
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
 * Servidor HTTP real JÁ VINCULADO em porta efêmera — no modo externo o chamador (o teste) é dono
 * do bind e do ciclo de vida (FR-005); o plugin apenas anexa o dispatcher. Substitui o padrão
 * "pickPort + portIsReachable" da feature 004: a prova é uma requisição real, não sondagem TCP.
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

async function connectMcpClient (port: number): Promise<Client> {
  const client = new Client({ name: 'lifecycle-test-client', version: '0.0.1' })
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)))
  return client
}

/** Nomes de tools via cliente MCP streamable — termômetro de descoberta do lifecycle. */
async function listToolNames (port: number): Promise<string[]> {
  const client = await connectMcpClient(port)
  try {
    const { tools } = await client.listTools()
    return tools.map((tool) => tool.name).sort()
  } finally {
    await client.close().catch(() => undefined)
  }
}

describe('apolloMcpPlugin — ciclo de vida (006: servidor do chamador intacto)', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('(a) shutdown NÃO toca o servidor do chamador: ele continua vivo e respondendo depois de serverWillStop()', async () => {
    // Inverte a asserção da feature 004 ("shutdown libera a porta"): no modo externo o encerramento
    // do plugin nunca fecha nem consome conexões do chamador (FR-005; data-model § 5 invariante 1).
    const { server, port } = await listenServer()
    try {
      const handlers = await startListeners(apolloMcpPlugin({ httpServer: server }), buildTestSchema())

      expect(await listToolNames(port)).not.toHaveLength(0)
      await handlers.serverWillStop()

      // Servidor segue vivo após o shutdown do plugin: rota não-MCP e endpoint MCP respondem.
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
      })
      expect(res.status).toBe(200)
      // O servidor permanece no mesmo estado de bind anterior ao shutdown.
      expect(server.listening).toBe(true)
    } finally {
      await closeServer(server)
    }
  })

  it('(b) drainServer/serverWillStop são idempotentes — chamados repetidamente não lançam', async () => {
    const { server, port } = await listenServer()
    try {
      const handlers = await startListeners(apolloMcpPlugin({ httpServer: server }), buildTestSchema())

      // Repetir cada handler (inclusive na ordem inversa: stop antes do drain) sem exceção.
      await expect(handlers.drainServer()).resolves.toBeUndefined()
      await handlers.drainServer()
      await handlers.drainServer()
      await expect(handlers.serverWillStop()).resolves.toBeUndefined()
      await handlers.serverWillStop()

      // Idempotência com efeito observável: nada do servidor foi destruído.
      expect(server.listening).toBe(true)
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'GET' })
      expect(res.status).toBe(405)
    } finally {
      await closeServer(server)
    }
  })

  it('(c) reinicialização em ciclo independente produz descoberta idêntica, sem duplicação', async () => {
    // A reutilização da MESMA porta (feature 004) não faz mais sentido: cada anexo é um servidor
    // do chamador. O invariante que sobrevive — stateless por request, nenhuma acumulação de
    // estado entre ciclos — é provado com dois servidores/ciclos sequenciais sobre o MESMO schema.
    const first = await listenServer()
    let handlers: ShutdownHandlers | undefined
    try {
      handlers = await startListeners(apolloMcpPlugin({ httpServer: first.server }), buildTestSchema())
      const before = await listToolNames(first.port)
      expect(before.length).toBeGreaterThan(0)
      await handlers.serverWillStop()

      const second = await listenServer()
      try {
        handlers = await startListeners(apolloMcpPlugin({ httpServer: second.server }), buildTestSchema())
        const after = await listToolNames(second.port)

        // SC herdado: mesmo conjunto, mesma cardinalidade (estado stateless por request).
        expect(after).toEqual(before)
        expect(new Set(after).size).toBe(after.length)
      } finally {
        await handlers.serverWillStop()
        await closeServer(second.server)
      }
    } finally {
      if (handlers != null) {
        await handlers.serverWillStop().catch(() => undefined)
      }
      await closeServer(first.server)
    }
  })

  it('rotas não-POST em /mcp seguem o transporte de referência: PUT → 405 (G6)', async () => {
    const { server, port } = await listenServer()
    try {
      const handlers = await startListeners(apolloMcpPlugin({ httpServer: server }), buildTestSchema())

      try {
        const res = await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'PUT' })
        expect(res.status).toBe(405)
      } finally {
        await handlers.serverWillStop()
      }
    } finally {
      await closeServer(server)
    }
  })

  it('(d/G5) falha interna do transporte vira EXECUTION_ERROR canônico sem vazar internals', async () => {
    const { server, port } = await listenServer()
    try {
      const handlers = await startListeners(apolloMcpPlugin({ httpServer: server }), buildTestSchema())

      // Simula a falha mais provável em runtime: o transporte rejeitando durante o serve.
      jest.spyOn(NodeStreamableHTTPServerTransport.prototype, 'handleRequest').mockRejectedValue(
        new Error('segredo-interno /Users/alguem/dev/caminho — nunca ao cliente')
      )
      // O listener loga no console (texto canônico sanitizado — G7); aqui é ruído intencional de
      // teste: o mock silencia a impressão e o restoreAllMocks do afterEach reverte.
      jest.spyOn(console, 'error').mockImplementation(() => undefined)

      try {
        const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
        })
        expect(res.status).toBe(500)
        const body = (await res.json()) as { error?: { message?: string } }
        const message = body.error?.message ?? ''
        // Envelope canônico de uma linha; mensagem interna substituída por texto genérico.
        expect(message).toMatch(/^\[graphql-schema-to-mcp\] EXECUTION_ERROR: /)
        expect(message.includes('\n')).toBe(false)
        expect(message.includes('segredo-interno')).toBe(false)
        expect(message.includes('/Users/')).toBe(false)
      } finally {
        await handlers.serverWillStop()
      }
    } finally {
      await closeServer(server)
    }
  })

  it('(d2/G5) erro já em envelope canônico atravessa sem reescrita (pass-through honesto)', async () => {
    const { server, port } = await listenServer()
    try {
      const handlers = await startListeners(apolloMcpPlugin({ httpServer: server }), buildTestSchema())
      const canonical = '[graphql-schema-to-mcp] SCHEMA_ERROR: schema corrompido (detalhe técnico)'

      jest.spyOn(NodeStreamableHTTPServerTransport.prototype, 'handleRequest').mockRejectedValue(
        new Error(canonical)
      )
      // Silencia o log canônico de servidor deste caminho de falha (G7 — texto já sanitizado).
      jest.spyOn(console, 'error').mockImplementation(() => undefined)

      try {
        const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
        })
        expect(res.status).toBe(500)
        const body = (await res.json()) as { error?: { message?: string } }
        // Pass-through: o texto canônico original permanece íntegro para o cliente.
        expect(body.error?.message).toBe(canonical)
      } finally {
        await handlers.serverWillStop()
      }
    } finally {
      await closeServer(server)
    }
  })

  it('(d3/G5) rejeição não-Error (valor opaco) também vira EXECUTION_ERROR genérico', async () => {
    const { server, port } = await listenServer()
    try {
      const handlers = await startListeners(apolloMcpPlugin({ httpServer: server }), buildTestSchema())

      jest.spyOn(NodeStreamableHTTPServerTransport.prototype, 'handleRequest').mockRejectedValue(
        'valor-opaco-sem-contexto'
      )
      // Silencia o log canônico de servidor deste caminho de falha (G7 — texto já sanitizado).
      jest.spyOn(console, 'error').mockImplementation(() => undefined)

      try {
        const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
        })
        expect(res.status).toBe(500)
        const body = (await res.json()) as { error?: { message?: string } }
        const message = body.error?.message ?? ''
        expect(message).toMatch(/^\[graphql-schema-to-mcp\] EXECUTION_ERROR: /)
        expect(message.includes('valor-opaco-sem-contexto')).toBe(false)
      } finally {
        await handlers.serverWillStop()
      }
    } finally {
      await closeServer(server)
    }
  })

  it('(e/G4) duas instâncias em servidores distintos mantêm ciclos isolados', async () => {
    const instanceA = await listenServer()
    const instanceB = await listenServer()
    let handlersA: ShutdownHandlers | undefined
    let handlersB: ShutdownHandlers | undefined

    try {
      handlersA = await startListeners(apolloMcpPlugin({ httpServer: instanceA.server }), buildTestSchema())
      handlersB = await startListeners(apolloMcpPlugin({ httpServer: instanceB.server }), buildTestSchema())

      // Descoberta independente em cada anexo (sem estado compartilhado — research D6).
      const toolsA = await listToolNames(instanceA.port)
      const toolsB = await listToolNames(instanceB.port)
      expect(toolsA).toEqual(toolsB)

      // Shutdown de A não afeta B: B continua servindo até seu próprio stop.
      await handlersA.serverWillStop()
      const res = await fetch(`http://127.0.0.1:${instanceB.port}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
      })
      expect(res.status).toBe(200)
    } finally {
      if (handlersB != null) {
        await handlersB.serverWillStop().catch(() => undefined)
      }
      if (handlersA != null) {
        await handlersA.serverWillStop().catch(() => undefined)
      }
      await closeServer(instanceA.server)
      await closeServer(instanceB.server)
    }
  })
})
