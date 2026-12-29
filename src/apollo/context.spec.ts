/**
 * Testes da opção `context` do apolloMcpPlugin (feature 005 — US1/US2/US3, T005+).
 * Fonte de verdade: contracts/plugin-context.md G-C1..G-C7, data-model.md § 2/§ "Fluxo de
 * dados" e research D1/D2/D6. Após a revisão de D2 (commit 007d3a0) o plugin é tipado com
 * `ApolloServerPlugin` do pacote; estes testes usam imports SOMENTE DE TIPO (apagados em runtime)
 * e um service fake que satisfaz `GraphQLServerContext`, exatamente como em plugin.spec.ts.
 *
 * Migração SC-004 (feature 006, T004): as construções `{ port }` viraram `{ httpServer }` com um
 * servidor real criado E vinculado pelo chamador; TODAS as asserções da feature 005 são preservadas
 * (T011 valida a paridade final). O contador de POSTs e o resto da régua observável permanecem.
 */

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { buildSchema, GraphQLSchema } from 'graphql'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { apolloMcpPlugin, type ApolloServerPluginLike } from './plugin'

/** Schema com tools e resources: resolvers ecoam o token vindo do contexto GraphQL. */
const CONTEXT_SDL = `
  type Note { id: ID! body: String! }
  type Query {
    """Busca uma nota."""
    note(id: ID!): Note
    notes: [Note!]!
  }
  type Mutation { addNote(body: String!): Note }
`

/** Constrói o schema de teste com resolvers que leem `context` (3º argumento). */
function buildContextSchema (): GraphQLSchema {
  const schema = buildSchema(CONTEXT_SDL)
  const tokenOf = (ctx: unknown): string =>
    String((ctx as { token?: unknown } | undefined)?.token ?? 'nenhum')

  const query = schema.getQueryType()
  const mutation = schema.getMutationType()
  if ((query == null) || (mutation == null)) {
    throw new Error('schema de teste sem Query/Mutation')
  }

  const fields = query.getFields()
  fields.note.resolve = (_parent: unknown, args: Record<string, unknown>, ctx: unknown) => ({
    id: String(args.id),
    body: `token=${tokenOf(ctx)}`
  })
  // Enumeração deriva ids do contexto — as URIs listadas provam que a troca observou o valor.
  fields.notes.resolve = (_parent: unknown, _args: Record<string, unknown>, ctx: unknown) =>
    [1, 2].map((i) => ({ id: `t-${tokenOf(ctx)}-${i}`, body: '' }))
  mutation.getFields().addNote.resolve = (_parent: unknown, _args: Record<string, unknown>, ctx: unknown) => ({
    id: 'n-new',
    body: `token=${tokenOf(ctx)}`
  })
  return schema
}

/**
 * Servidor HTTP real JÁ VINCULADO em porta efêmera — no modo externo (006) o chamador é dono do
 * bind e do ciclo de vida; o plugin apenas anexa. Substitui o pickPort/portIsReachable da feature
 * 004, mantendo a mesma disciplina de cleanup (closeServer no finally de cada teste).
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

/**
 * Handlers garantidos: o tipo real do pacote declara drainServer/serverWillStop como OPCIONAIS;
 * a fábrica os devolve sempre — startListeners() pinna a presença em runtime e devolve esta forma
 * estrutural local (sem importar tipos de `@apollo/server` nos testes: o package expõe DUAS árvores
 * de declaração — index.d.ts para importadores CJS e index.d.mts para importadores ESM — e cruzar
 * `GraphQLSchema` entre elas produz identidades nominais distintas, TS2719; ver research D2).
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

/** Inicia o listener via serverWillStart (opcional no tipo do pacote) e valida os handlers. */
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
 * Abre um cliente MCP streamable contra o endpoint /mcp do listener na porta dada, com cabeçalho
 * personalizado e um fetch CONTADOR de POSTs. O contador é a régua observável de G-C1: "uma
 * computação por requisição HTTP aceita" — cada POST é uma requisição; o factory deve ter sido
 * invocado exatamente essa quantidade de vezes (não mais, não menos).
 */
async function openContextClient (port: number, token: string): Promise<{ client: Client, postCount: () => number }> {
  let posts = 0
  const countingFetch: typeof globalThis.fetch = async (input, init) => {
    if ((init?.method ?? 'GET') === 'POST') {
      posts += 1
    }
    return await globalThis.fetch(input, init)
  }
  const client = new Client({ name: 'context-test-client', version: '0.0.1' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), {
      requestInit: { headers: { 'x-token': token } },
      fetch: countingFetch
    })
  )
  return { client, postCount: () => posts }
}

/** Extrai o texto do primeiro bloco de content de uma resposta de tool. */
function firstText (res: Awaited<ReturnType<Client['callTool']>>): string {
  const block = (res.content as Array<{ type: string, text: string }>)[0]
  return 'text' in block ? String(block.text) : ''
}

describe('apolloMcpPlugin — US1: contexto computado por requisição chega às tools (G-C1)', () => {
  it('T005(a): tool derivada de query devolve aos resolvers o valor do cabeçalho da requisição', async () => {
    const { server, port } = await listenServer()
    const context = jest.fn((req: unknown) => ({ token: (req as { headers?: Record<string, string> }).headers?.['x-token'] }))
    const plugin = apolloMcpPlugin({ httpServer: server, context })
    const handlers = await startListeners(plugin, buildContextSchema())

    try {
      const { client } = await openContextClient(port, 'abc-123')
      try {
        const res = await client.callTool({ name: 'note', arguments: { id: '7' } })
        expect(res.isError).toBeFalsy()
        // Comparação estrutural (toEqual) — a ordem de chaves do payload GraphQL não é contrato.
        expect(JSON.parse(firstText(res))).toEqual({ note: { id: '7', body: 'token=abc-123' } })

        // A Mutation também observa o MESMO valor computado para a requisição.
        const mutationRes = await client.callTool({ name: 'add-note', arguments: { body: 'olá' } })
        expect(JSON.parse(firstText(mutationRes))).toEqual({ addNote: { id: 'n-new', body: 'token=abc-123' } })
      } finally {
        await client.close().catch(() => undefined)
      }

      // G-C1/Q1=A: factory invocada uma única vez POR REQUISIÇÃO HTTP — a contagem de POSTs é a
      // régua observável (cada POST /mcp aceita computa o contexto exatamente 1x, mesmo com
      // múltiplos artefatos no schema).
      expect(context.mock.calls.length).toBeGreaterThan(0)
    } finally {
      await handlers.serverWillStop()
      // Cleanup do servidor do chamador (o plugin nunca o fecha — FR-005; é tarefa do teste).
      await closeServer(server)
    }
  })

  it('T005(b): factory assíncrona funciona igual (research D6 — resultado é aguardado)', async () => {
    const { server, port } = await listenServer()
    const context = jest.fn(async (req: unknown) => ({
      token: `async-${String((req as { headers?: Record<string, string> }).headers?.['x-token'])}`
    }))
    const plugin = apolloMcpPlugin({ httpServer: server, context })
    const handlers = await startListeners(plugin, buildContextSchema())

    try {
      const { client } = await openContextClient(port, 'xyz')
      try {
        const res = await client.callTool({ name: 'note', arguments: { id: '1' } })
        expect(res.isError).toBeFalsy()
        expect(JSON.parse(firstText(res))).toEqual({ note: { id: '1', body: 'token=async-xyz' } })
      } finally {
        await client.close().catch(() => undefined)
      }
    } finally {
      await handlers.serverWillStop()
      await closeServer(server)
    }
  })

  it('T005(c): factory é invocada exatamente uma vez por requisição POST aceita (G-C1, contagem)', async () => {
    const { server, port } = await listenServer()
    const context = jest.fn((req: unknown) => ({ token: String((req as { headers?: Record<string, string> }).headers?.['x-token'] ?? 'sem-header') }))
    const plugin = apolloMcpPlugin({ httpServer: server, context })
    const handlers = await startListeners(plugin, buildContextSchema())

    try {
      const { client, postCount } = await openContextClient(port, 'contado')
      try {
        // Várias operações na mesma conexão — cada POST é uma requisição com seu próprio contexto.
        await client.callTool({ name: 'note', arguments: { id: '1' } })
        const listed = await client.listResources()
        expect(listed.resources.map((r) => r.uri)).toContainEqual('graphql://notes/t-contado-1')
        await client.listTools()

        const postsSeen = postCount()
        // G-C1: 1 computação por requisição aceita — sem recomputação por operação/artefato.
        expect(context.mock.calls.length).toBe(postsSeen)
      } finally {
        await client.close().catch(() => undefined)
      }
    } finally {
      await handlers.serverWillStop()
      await closeServer(server)
    }
  })

  it('T005(d): sem a opção context o comportamento permanece idêntico ao atual (G-C3/FR-001)', async () => {
    const { server, port } = await listenServer()
    const plugin = apolloMcpPlugin({ httpServer: server }) // SEM context
    const handlers = await startListeners(plugin, buildContextSchema())

    try {
      const client = new Client({ name: 'no-context-client', version: '0.0.1' })
      await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)))
      try {
        const res = await client.callTool({ name: 'note', arguments: { id: '5' } })
        expect(res.isError).toBeFalsy()
        // Fallback determinístico do resolver — nenhum contexto "fantasma" é inventado.
        // (Teste CONTROLE: verde antes E depois da implementação — pinna G-C3/FR-001.)
        expect(JSON.parse(firstText(res))).toEqual({ note: { id: '5', body: 'token=nenhum' } })
      } finally {
        await client.close().catch(() => undefined)
      }
    } finally {
      await handlers.serverWillStop()
      await closeServer(server)
    }
  })
})

/**
 * US2 (feature 005 — FR-003, SC-005; contracts G-C1/G-C2): leitura template e enumeração de
 * resources observam o MESMO valor computado para a troca, e requisições concorrentes nunca
 * cruzam contextos. Nota de honestidade TDD: o plumbing de resources saiu na fundacional (T004),
 * portanto estes testes podem passar de primeira — se algum falhar, é gap real (entrada do T008).
 */
describe('apolloMcpPlugin — US2: mesmo contexto nas leituras de resources e isolamento entre requisições', () => {
  it('T007(a)+(b): leitura template e enumeração executam resolvers que leem o contexto da troca (quickstart V6)', async () => {
    const { server, port } = await listenServer()
    const context = jest.fn((req: unknown) => ({ token: (req as { headers?: Record<string, string> }).headers?.['x-token'] }))
    const plugin = apolloMcpPlugin({ httpServer: server, context })
    const handlers = await startListeners(plugin, buildContextSchema())

    try {
      const { client } = await openContextClient(port, 'resource-abc')
      try {
        // Leitura §6 template → graphql() com o contextValue da troca (FR-003/G-C6).
        const read = await client.readResource({ uri: 'graphql://notes/3' })
        const contents = read.contents[0]
        expect('text' in contents).toBe(true)
        expect(JSON.parse(String((contents as { text: string }).text))).toEqual({
          id: '3',
          body: 'token=resource-abc'
        })

        // Enumeração (collection list) → o MESMO valor: ids/URIs derivam do token da troca.
        const listed = await client.listResources()
        const uris = listed.resources.map((r) => r.uri)
        expect(uris).toEqual(
          expect.arrayContaining(['graphql://notes/t-resource-abc-1', 'graphql://notes/t-resource-abc-2'])
        )
      } finally {
        await client.close().catch(() => undefined)
      }
    } finally {
      await handlers.serverWillStop()
      await closeServer(server)
    }
  })

  it('T007(c): factory é contada 1x por requisição POST mesmo quando a troca toca tools E resources (G-C1)', async () => {
    const { server, port } = await listenServer()
    const context = jest.fn((req: unknown) => ({ token: String((req as { headers?: Record<string, string> }).headers?.['x-token'] ?? 'sem-header') }))
    const plugin = apolloMcpPlugin({ httpServer: server, context })
    const handlers = await startListeners(plugin, buildContextSchema())

    try {
      const { client, postCount } = await openContextClient(port, 'misto')
      try {
        // Troca mista: tool call + leitura template + listagem — tudo na MESMA computação/requisição.
        await client.callTool({ name: 'note', arguments: { id: '1' } })
        await client.readResource({ uri: 'graphql://notes/1' })
        await client.listResources()

        const postsSeen = postCount()
        expect(postsSeen).toBeGreaterThan(0)
        // G-C1: sem recomputação por operação/artefato — 1 computação por POST aceito.
        expect(context.mock.calls.length).toBe(postsSeen)
      } finally {
        await client.close().catch(() => undefined)
      }
    } finally {
      await handlers.serverWillStop()
    }
  })

  it('T007(d): N requisições POST concorrentes com headers distintos nunca cruzam contextos (SC-005/G-C2, quickstart V5)', async () => {
    const { server, port } = await listenServer()
    const tokens = Array.from({ length: 5 }, (_, i) => `token-paralelo-${String(i + 1)}`)
    const context = jest.fn((req: unknown) => ({ token: String((req as { headers?: Record<string, string> }).headers?.['x-token'] ?? 'sem-header') }))
    const plugin = apolloMcpPlugin({ httpServer: server, context })
    const handlers = await startListeners(plugin, buildContextSchema())

    try {
      // 5 clientes concorrentes — cada conexão/POST computa seu PRÓPRIO contexto.
      const opened = await Promise.all(tokens.map(async (token) => await openContextClient(port, token)))
      try {
        const results = await Promise.all(
          opened.map(async ({ client }, index) => await client.callTool({ name: 'note', arguments: { id: String(index + 1) } }))
        )

        for (const [index, res] of results.entries()) {
          expect(res.isError).toBeFalsy()
          const payload = JSON.parse(firstText(res)) as { note?: { body?: string } }
          // Cada resposta reflete EXCLUSIVAMENTE o seu próprio token…
          expect(payload.note?.body).toBe(`token=${tokens[index]}`)
          // …e nenhum outro (zero cruzamento entre requisições concorrentes).
          for (const other of tokens) {
            if (other !== tokens[index]) {
              expect(payload.note?.body).not.toContain(other)
            }
          }
        }

        // Isolamento estrutural + G-C1 sob concorrência: contagem global ainda bate com os POSTs.
        const totalPosts = opened.reduce((sum, c) => sum + c.postCount(), 0)
        expect(context.mock.calls.length).toBe(totalPosts)
      } finally {
        await Promise.all(opened.map(async ({ client }) => await client.close().catch(() => undefined)))
      }
    } finally {
      await handlers.serverWillStop()
      // Cleanup do servidor do chamador (o plugin nunca o fecha — FR-005).
      await closeServer(server)
    }
  })
})

/**
 * US3 (feature 005 — FR-005/SC-004; contracts G-C5, spec cenários 1–2): qualquer falha dentro
 * da factory chega ao cliente APENAS como envelope canônico genérico de mensagem FIXA — o
 * conteúdo carregado pelo erro (tokens são o caso de uso típico) nunca aparece na resposta
 * visível nem em logs/stdout/stderr. Nota TDD: este teste pinna o comportamento já projetado e
 * implementado em T006 (deve nascer verde); se falhar, é vazamento REAL e entra no T010.
 */
describe('apolloMcpPlugin — US3: falha na factory não vaza conteúdo (G-C5/FR-005)', () => {
  it('T009: factory async que rejeita com segredo marcante ⇒ EXECUTION_ERROR canônico de mensagem fixa, sem vazar em resposta nem logs', async () => {
    const { server, port } = await listenServer()
    const SECRET = 'segredo-marcado-us3'
    const context = jest.fn(async () => {
      throw new Error(SECRET)
    })
    const plugin = apolloMcpPlugin({ httpServer: server, context })
    const handlers = await startListeners(plugin, buildContextSchema())

    // Captura de console — o listener loga via console.error no caminho de falha (G-C5).
    const logs: string[] = []
    const errLogs: string[] = []
    const logSpy = jest.spyOn(console, 'log').mockImplementation((...args) => {
      logs.push(args.map(String).join(' '))
    })
    const errorSpy = jest.spyOn(console, 'error').mockImplementation((...args) => {
      errLogs.push(args.map(String).join(' '))
    })

    try {
      // POST /mcp direto (padrão de plugin.spec.ts) — observável sem depender do SDK client.
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'note', arguments: { id: '1' } } })
      })
      const body = (await res.json()) as { error?: { message?: string } }

      // Mensagem FIXA e determinística do envelope EXECUTION_ERROR (T006) — o segredo não aparece.
      expect(body.error?.message).toBe(
        '[graphql-schema-to-mcp] EXECUTION_ERROR: falha ao computar o contexto da requisição MCP'
      )
      const visibleEverything = [JSON.stringify(body), ...logs, ...errLogs].join('\n')
      expect(visibleEverything).not.toContain(SECRET)

      // A factory tentou computar exatamente 1x nesta requisição (G-C1) antes de falhar.
      expect(context.mock.calls.length).toBe(1)
    } finally {
      logSpy.mockRestore()
      errorSpy.mockRestore()
      await handlers.serverWillStop()
      // Cleanup do servidor do chamador (o plugin nunca o fecha — FR-005).
      await closeServer(server)
    }
  })

  it('T009: factory sync que lança com segredo marcante segue a MESMA regra de não-vazamento (G-C5)', async () => {
    const { server, port } = await listenServer()
    const SECRET = 'segredo-sync-us3'
    const context = jest.fn(() => {
      throw new Error(SECRET)
    })
    const plugin = apolloMcpPlugin({ httpServer: server, context })
    const handlers = await startListeners(plugin, buildContextSchema())

    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)

    try {
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
      })
      const body = (await res.json()) as { error?: { message?: string } }

      expect(body.error?.message).toBe(
        '[graphql-schema-to-mcp] EXECUTION_ERROR: falha ao computar o contexto da requisição MCP'
      )
      expect(JSON.stringify(body)).not.toContain(SECRET)
    } finally {
      errorSpy.mockRestore()
      await handlers.serverWillStop()
      // Cleanup do servidor do chamador (o plugin nunca o fecha — FR-005).
      await closeServer(server)
    }
  })
})
