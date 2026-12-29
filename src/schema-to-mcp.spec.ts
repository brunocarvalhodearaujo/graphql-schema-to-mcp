/**
 * Testes do registro automático (T010 — US1, quickstart V1/V2).
 * Fonte de verdade: contracts/public-api.md (assinatura `schemaToMcp`),
 * contracts/schema-mapping.md §2 (nomes determinísticos) e §5 (campos de operação → tools),
 * data-model.md SchemaSource/MappingRegistry/OperationEntry (regras 1–3: determinismo,
 * imutabilidade da entrada, preservação de metadados).
 *
 * Verificação via cliente MCP in-memory (o consumidor real): listTools/callTool expõem o que
 * o SDK gera a partir dos registros — é isso que o quickstart V1/V2 descreve como "esperado".
 */

import { Client } from '@modelcontextprotocol/client'
import { InMemoryTransport, McpServer } from '@modelcontextprotocol/server'
import {
  buildSchema,
  GraphQLInputObjectType,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLString
} from 'graphql'
import { schemaToMcp } from './index'

/** Tool como chega ao cliente via listTools (forma observável do contrato público). */
interface ListedTool {
  name: string
  description?: string
  inputSchema?: unknown
}

/**
 * Escape hatch de tipo para testes dos caminhos vermelhos: shapes inválidos intencionais alimentam
 * `schemaToMcp` via este helper. O cast vive aqui uma única vez — asserções `as` em object literals
 * são proibidas pelo Standard Style (@typescript-eslint/consistent-type-assertions); Princípio V
 * exige documentar o override num ponto único e legível.
 */
const invalid = (options: unknown): never => options as never

/** Conecta um McpServer já alimentado por schemaToMcp a um Client in-memory. */
async function connectAfterRegister (schema: GraphQLSchema): Promise<{ client: Client }> {
  const mcpServer = new McpServer({ name: 'graphql-schema-to-mcp-test', version: '0.0.1' })
  schemaToMcp({ schema, mcpServer })
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair()
  await mcpServer.connect(serverTransport)
  const client = new Client({ name: 'test-client', version: '0.0.1' })
  await client.connect(clientTransport)
  return { client }
}

/** Registra resolvers spyáveis em um tipo objeto do schema (para asserções de execução). */
function attachSpyResolvers (
  schema: GraphQLSchema,
  typeName: string,
  resolvers: Record<string, (args: Record<string, unknown>) => unknown>
): void {
  const type = schema.getType(typeName)
  if (!(type instanceof GraphQLObjectType)) {
    throw new Error(`tipo ${typeName} ausente do schema`)
  }
  for (const [fieldName, fn] of Object.entries(resolvers)) {
    const fields = type.getFields()
    if (!(fieldName in fields)) {
      throw new Error(`campo ${typeName}.${fieldName} ausente`)
    }
    // ResolveFn GraphQL: (source, args, context, info) — adaptamos expondo apenas `args`.
    const wrapped = jest.fn(
      (_parent: unknown, args: Record<string, unknown>, _context: unknown): unknown => fn(args)
    )
    fields[fieldName].resolve = wrapped
  }
}

/** Snapshot estrutural do typeMap — usado para provar que a entrada não é mutada. */
function snapshotTypeMap (schema: GraphQLSchema): string {
  const entries = Object.keys(schema.getTypeMap())
    .sort()
    .map((name) => {
      const type = schema.getType(name)
      if (type === undefined) {
        throw new Error(`tipo ${name} ausente do typeMap`)
      }
      const withFields = type as GraphQLObjectType & { getFields?: () => Record<string, unknown> }
      // typeof no caminho completo mantém o receiver (withFields.getFields()) — escalares/enums
      // não têm getFields em runtime e ficam com fieldNames undefined (snapshots determinísticos).
      const fieldNames = typeof withFields.getFields === 'function' ? Object.keys(withFields.getFields()) : undefined
      return {
        name,
        kind: (type as unknown as { kind: string }).kind,
        description: (type as { description?: string }).description ?? null,
        fieldNames
      }
    })
  return JSON.stringify(entries)
}

describe('schemaToMcp — US1 registro automático (quickstart V1/V2)', () => {
  test('V1: uma tool por campo não-interno de Query e Mutation, com descrições da SDL preservadas', async () => {
    const schema = buildSchema(`
      type Query {
        """Retorna pong para confirmar conectividade."""
        ping: String
        health: Boolean
      }
      type Mutation {
        """No-op de demonstração."""
        noop: Boolean
      }
    `)

    const { client } = await connectAfterRegister(schema)
    const tools: ListedTool[] = (await client.listTools()).tools as never

    // Nomes kebab-case estáveis (§2 regra 1); nenhuma tool interna (__schema/__type).
    expect(tools.map((t) => t.name)).toEqual(['noop', 'health', 'ping'])

    const byName = Object.fromEntries(tools.map((t) => [t.name, t]))
    // FR-003: descrição preservada da SDL.
    expect(byName.ping?.description).toBe('Retorna pong para confirmar conectividade.')
    expect(byName.noop?.description).toBe('No-op de demonstração.')
    // §5 regra 1: sem descrição na SDL → fallback determinístico "Query: <campo>".
    expect(byName.health?.description).toBe('Query: health')
  })

  test('V2: argumento opcional com default (isCompleted: Boolean = false) chega inspecionável via JSON Schema do SDK', async () => {
    const schema = buildSchema(`
      type Todo { id: ID! title: String! done: Boolean! }
      type Query {
        """Busca uma todo pelo id."""
        todo(id: ID!, isCompleted: Boolean = false): Todo
      }
    `)

    const spy = jest.fn((_parent: unknown, args: Record<string, unknown>) => ({
      id: String(args.id),
      title: 'Comprar café',
      done: false
    }))
    attachSpyResolvers(schema, 'Query', { todo: (args) => spy(null, args) })

    const { client } = await connectAfterRegister(schema)
    const tools: ListedTool[] = (await client.listTools()).tools as never
    const todoTool = tools.find((t) => t.name === 'todo')

    expect(todoTool?.description).toBe('Busca uma todo pelo id.')
    // FR-003 + §4 linha defaults: default inspecionável no JSON Schema gerado pelo SDK.
    const inputSchema = todoTool?.inputSchema as { properties?: Record<string, unknown> }
    expect(inputSchema.properties?.isCompleted).toMatchObject({ default: false })
    expect(inputSchema.properties?.id).toBeDefined()

    // Omissão do argumento → default aplicado antes da execução GraphQL (spy vê false).
    const res = await client.callTool({ name: 'todo', arguments: { id: 't1' } })
    expect(res.isError).toBeFalsy()
    expect(spy).toHaveBeenCalledTimes(1)
    expect((spy.mock.calls[0] as [unknown, Record<string, unknown>])[1].isCompleted).toBe(false)

    // Fornecimento explícito → passa adiante sem alteração.
    await client.callTool({ name: 'todo', arguments: { id: 't2', isCompleted: true } })
    expect((spy.mock.calls[1] as [unknown, Record<string, unknown>])[1].isCompleted).toBe(true)

    // §5 regra 2: content[] com JSON.stringify(result.data) como texto.
    const callRes = await client.callTool({ name: 'todo', arguments: { id: 't3' } })
    const payload = JSON.parse((callRes.content as Array<{ type: string, text: string }>)[0].text)
    expect(payload.todo).toMatchObject({ id: 't3', title: 'Comprar café' })
  })

  test('campo sem argumentos (ping) é invocável e devolve data como JSON no content[]', async () => {
    const schema = buildSchema('type Query { ping: String }')
    attachSpyResolvers(schema, 'Query', { ping: () => 'pong' })

    const { client } = await connectAfterRegister(schema)
    const res = await client.callTool({ name: 'ping', arguments: {} })

    expect(res.isError).toBeFalsy()
    const payload = JSON.parse((res.content as Array<{ type: string, text: string }>)[0].text)
    expect(payload).toEqual({ ping: 'pong' })
  })

  test('o schema recebido não é mutado (data-model Regra 2) e a conversão é determinística (Regra 1)', async () => {
    const sdl = `
      type Todo { id: ID! title: String! }
      type Query {
        todo(id: ID!): Todo
        ping: String
      }
      type Mutation { createTodo(title: String!): Todo }
    `
    const schema = buildSchema(sdl)
    const before = snapshotTypeMap(schema)

    const first = await connectAfterRegister(schema)
    const after = snapshotTypeMap(schema)
    expect(after).toBe(before)

    // Mesmo schema em outro servidor → listagem idêntica (determinismo §2/Regra 1).
    const second = await connectAfterRegister(buildSchema(sdl))
    const listingA = (await first.client.listTools()).tools
    const listingB = (await second.client.listTools()).tools
    expect(listingB).toEqual(listingA)
  })

  test('entrada inválida vira erro SCHEMA_ERROR com mensagem segura (contrato error-contract)', () => {
    // options ausente/campos obrigatórios faltando — uso programático incorreto no servidor.
    expect(() => schemaToMcp(invalid({}))).toThrow(/\[graphql-schema-to-mcp\] SCHEMA_ERROR:/)
    // options não é objeto (guarda primário do orquestrador — public-api.md pré-condições).
    expect(() => schemaToMcp(null as never)).toThrow(/\[graphql-schema-to-mcp\] SCHEMA_ERROR:/)
    expect(() => schemaToMcp('opcoes' as never)).toThrow(/\[graphql-schema-to-mcp\] SCHEMA_ERROR:/)
    const mcpServer = new McpServer({ name: 'x', version: '0.0.1' })
    // schema não é GraphQLSchema.
    expect(() => schemaToMcp({ schema: 42 as never, mcpServer })).toThrow(
      /\[graphql-schema-to-mcp\] SCHEMA_ERROR:/
    )
    // mcpServer não é McpServer.
    expect(() => schemaToMcp({ schema: buildSchema('type Query { ping: String }'), mcpServer: invalid({}) })).toThrow(
      /\[graphql-schema-to-mcp\] SCHEMA_ERROR:/
    )
  })

  test('campos __-prefixados de Query/Mutation nunca viram tools (§1 internals)', async () => {
    // buildSchema aceita nomes __ em tipos raiz; a conversão deve ignorá-los (§1: "Nenhuma
    // tool/resource MCP deriva de campos ou tipos __*").
    const schema = buildSchema('type Query { __ghost: String ping: String }')

    const { client } = await connectAfterRegister(schema)
    const tools: ListedTool[] = (await client.listTools()).tools as never

    expect(tools.map((t) => t.name)).toEqual(['ping'])
  })
})

describe('schemaToMcp — seleção e execução (§5/§7 schema-mapping)', () => {
  test('Mutation usa verbo "mutation", fallback "Mutation: <campo>" e args como variáveis', async () => {
    // Args declaradas fora de ordem alfabética: o shape registrado deve seguir a ordem
    // determinística (§2 regra 2) independente da declaração — id antes de priority.
    const schema = buildSchema(`
      type Query { ping: String }
      type Mutation { completeTodo(priority: Int, id: ID!): Boolean }
    `)
    const spy = jest.fn((_parent: unknown, args: Record<string, unknown>) => args.id !== undefined)
    attachSpyResolvers(schema, 'Mutation', { completeTodo: (args) => spy(null, args) })

    const { client } = await connectAfterRegister(schema)
    const tools: ListedTool[] = (await client.listTools()).tools as never
    const byName = Object.fromEntries(tools.map((t) => [t.name, t]))

    // §5 regra 1: sem descrição na SDL → fallback determinístico com verbo correto.
    expect(byName['complete-todo']?.description).toBe('Mutation: completeTodo')
    // Shape segue ordem alfabética (id < priority), não a ordem de declaração.
    const properties = (byName['complete-todo']?.inputSchema as { properties?: Record<string, unknown> })
      .properties
    expect(Object.keys(properties ?? [])).toEqual(['id', 'priority'])

    // Execução real: verbo mutation + variável $id com o tipo declarado na SDL.
    const res = await client.callTool({ name: 'complete-todo', arguments: { id: 't1' } })
    expect(res.isError).toBeFalsy()
    expect(spy).toHaveBeenCalledTimes(1)
    expect((spy.mock.calls[0] as [unknown, Record<string, unknown>])[1]).toMatchObject({ id: 't1' })
    const payload = JSON.parse((res.content as Array<{ type: string, text: string }>)[0].text)
    expect(payload).toEqual({ completeTodo: true })
  })

  test('argumento opcional sem default é omitido do documento quando o cliente não envia nada', async () => {
    const schema = buildSchema('type Query { greet(name: String): String }')
    const spy = jest.fn((args: Record<string, unknown>) => `olá ${String(args.name ?? 'mundo')}`)
    attachSpyResolvers(schema, 'Query', { greet: (args) => spy(args) })

    const { client } = await connectAfterRegister(schema)
    // {} → nenhum $name no documento → o executor GraphQL não passa o argumento.
    const res = await client.callTool({ name: 'greet', arguments: {} })

    expect(res.isError).toBeFalsy()
    expect(spy).toHaveBeenCalledTimes(1)
    const payload = JSON.parse((res.content as Array<{ type: string, text: string }>)[0].text)
    expect(payload).toEqual({ greet: 'olá mundo' })
  })

  test('argumento obrigatório omitido → envelope INVALID_INPUT com field=term (US3/T019-T020; antes: errors[] serializado)', async () => {
    const schema = buildSchema('type Query { search(term: String!): String }')

    const { client } = await connectAfterRegister(schema)
    // T020: a validação estrita no callback intercepta ANTES do executor — o shape registrado
    // permissivo permanece (V2/FR-003), mas a barreira canônica é agora o envelope do contrato.
    const res = await client.callTool({ name: 'search', arguments: {} })

    expect(res.isError).toBe(true)
    const text = (res.content as Array<{ type: string, text: string }>)[0].text
    expect(text).toMatch(/^\[graphql-schema-to-mcp\] INVALID_INPUT: .+ \| field=term$/)
  })

  test('unions usam fragmentos inline pelos concretos em ordem alfabética (§7)', async () => {
    // Membros declarados fora de ordem (Movie | Book): a seleção ordena os fragmentos.
    const schema = buildSchema(`
      type Book { title: String }
      type Movie { title: String rating: Int }
      union Media = Movie | Book
      type Query { media: Media }
    `)
    attachSpyResolvers(schema, 'Query', {
      media: () => ({ __typename: 'Book', title: 'Dom Casmurro' })
    })

    const { client } = await connectAfterRegister(schema)
    const res = await client.callTool({ name: 'media', arguments: {} })

    expect(res.isError).toBeFalsy()
    // Só os campos da seleção inline do tipo concreto retornam (Book sem rating).
    const payload = JSON.parse((res.content as Array<{ type: string, text: string }>)[0].text)
    expect(payload).toEqual({ media: { title: 'Dom Casmurro' } })
  })

  test('interfaces usam implementações via getImplementations (§7)', async () => {
    const schema = buildSchema(`
      interface Node { id: ID! }
      type Author implements Node { id: ID! name: String }
      type Query { node(id: ID!): Node }
    `)
    attachSpyResolvers(schema, 'Query', {
      node: () => ({ __typename: 'Author', id: 'a1', name: 'Machado' })
    })

    const { client } = await connectAfterRegister(schema)
    const res = await client.callTool({ name: 'node', arguments: { id: 'a1' } })

    expect(res.isError).toBeFalsy()
    const payload = JSON.parse((res.content as Array<{ type: string, text: string }>)[0].text)
    expect(payload).toEqual({ node: { id: 'a1', name: 'Machado' } })
  })

  test('interface sem implementações degrada para __typename em vez de documento inválido', async () => {
    const schema = buildSchema('interface Tagged { label: String } type Query { tag: Tagged }')

    const { client } = await connectAfterRegister(schema)
    const res = await client.callTool({ name: 'tag', arguments: {} })

    // Sem resolver, o campo devolve null — mas o documento precisa ser válido (§5 regra 2).
    expect(res.isError).toBeFalsy()
    const payload = JSON.parse((res.content as Array<{ type: string, text: string }>)[0].text)
    expect(payload).toEqual({ tag: null })
  })

  test('enum não recebe subseleção e retorna o valor bruto', async () => {
    const schema = buildSchema('enum Status { OPEN DONE } type Query { status: Status }')
    attachSpyResolvers(schema, 'Query', { status: () => 'OPEN' })

    const { client } = await connectAfterRegister(schema)
    const res = await client.callTool({ name: 'status', arguments: {} })

    expect(res.isError).toBeFalsy()
    const payload = JSON.parse((res.content as Array<{ type: string, text: string }>)[0].text)
    expect(payload).toEqual({ status: 'OPEN' })
  })

  test('tipo recursivo não gera documento infinito — membros já em seleção caem para __typename', async () => {
    const schema = buildSchema(`
      type Person { name: String friends: [Person!] }
      type Query { person(id: ID!): Person }
    `)
    attachSpyResolvers(schema, 'Query', {
      person: () => ({ name: 'Ana', friends: [{ name: 'Bo' }] })
    })

    const { client } = await connectAfterRegister(schema)
    const res = await client.callTool({ name: 'person', arguments: { id: 'p1' } })

    expect(res.isError).toBeFalsy()
    // A seleção é "friends { __typename } name" — o guard de ciclos (§5 regra 2) mantém o doc válido.
    const payload = JSON.parse((res.content as Array<{ type: string, text: string }>)[0].text)
    expect(payload.person).toEqual({ friends: [{ __typename: 'Person' }], name: 'Ana' })
  })
})

describe('schemaToMcp — guardas defensivos com schemas programáticos fora do contrato SDL', () => {
  test('objeto sem campos (construível só via API) registra a tool e o documento degrada para __typename', async () => {
    // A SDL exige ≥1 campo em tipos objeto; via API é construível. O guard de seleção (§5 regra 2)
    // devolve `{ __typename }`: o documento bem-formado chega ao executor, que rejeita o tipo vazio
    // — sem crash e sem documento sintaticamente inválido. US3/T020: a falha do executor vira
    // envelope EXECUTION_ERROR seguro; a mensagem crua do GraphQL NÃO é repassada ao cliente.
    const Empty = new GraphQLObjectType({ name: 'Empty', fields: {} })
    const Query = new GraphQLObjectType({ name: 'Query', fields: { empty: { type: Empty } } })
    const schema = new GraphQLSchema({ query: Query })

    const { client } = await connectAfterRegister(schema)
    const tools: ListedTool[] = (await client.listTools()).tools as never
    expect(tools.map((t) => t.name)).toEqual(['empty']) // registro não é bloqueado pelo tipo degenerado

    const res = await client.callTool({ name: 'empty', arguments: {} })
    expect(res.isError).toBe(true)
    const text = (res.content as Array<{ type: string, text: string }>)[0].text
    expect(text).toMatch(/^\[graphql-schema-to-mcp\] EXECUTION_ERROR: .+$/)
    expect(text).not.toContain('must define one or more fields')
  })

  test('input object em posição de saída (impossível na SDL) não quebra — seleção cai para __typename', async () => {
    const Filter = new GraphQLInputObjectType({ name: 'Filter', fields: { q: { type: GraphQLString } } })
    // Schema intencionalmente inválido (input object em posição de saída — o contrato tipado
    // proíbe; só um consumidor JS sem tipos chega a isso). O cast `as never` marca a intenção.
    const Query = new GraphQLObjectType({ name: 'Query', fields: { t: { type: Filter as never } } })
    const schema = new GraphQLSchema({ query: Query })

    const { client } = await connectAfterRegister(schema)
    // O documento gerado é `query T { t { __typename } }` — bem-formado thanks ao fallback do
    // guard (tipo que não é union/interface nem objeto selecionável → __typename). O executor
    // rejeita o tipo na validação de schema. US3/T020: envelope EXECUTION_ERROR seguro; a causa
    // interna ('must be Output Type') permanece fora da resposta ao cliente.
    const res = await client.callTool({ name: 't', arguments: {} })
    expect(res.isError).toBe(true)
    const text = (res.content as Array<{ type: string, text: string }>)[0].text
    expect(text).toMatch(/^\[graphql-schema-to-mcp\] EXECUTION_ERROR: .+$/)
    expect(text).not.toContain('must be Output Type')
  })
})

/**
 * T003 (feature 005 — research D1): plumbing NEUTRO `contextValue` em SchemaToMcpOptions.
 * Testes escritos ANTES da implementação (TDD vermelho): os resolvers leem o 3º argumento
 * (o contexto GraphQL) e ecoam um marcador; sem o campo propagado, asserções falham hoje.
 * Nota de verificação: a variável intermediária abaixo evita o excess-property check do
 * TypeScript enquanto `SchemaToMcpOptions` ainda não declara `contextValue` — evidência de
 * vermelhidade compilável até T004 tornar o campo canônico.
 */
describe('schemaToMcp — contextValue plumbing (feature 005, D1)', () => {
  const CONTEXT_MARKER = 'marcador-t003'

  /** Resolvers que leem `context` (3º argumento do field resolver) e ecoam o marcador. */
  function buildContextAwareSchema (): GraphQLSchema {
    const schema = buildSchema(`
      type Note { id: ID! body: String! }
      type Query { note(id: ID!): Note, notes: [Note!]! }
      type Mutation { addNote(body: String!): Note }
    `)
    const markerOf = (ctx: unknown): string =>
      String((ctx as { marker?: unknown } | undefined)?.marker ?? 'ausente')
    const query = schema.getQueryType()
    const mutation = schema.getMutationType()
    if ((query == null) || (mutation == null)) {
      throw new Error('schema de teste sem Query/Mutation')
    }

    const fields = query.getFields()
    fields.note.resolve = (_parent: unknown, args: Record<string, unknown>, ctx: unknown) => ({
      id: String(args.id),
      body: `ctx=${markerOf(ctx)}`
    })
    // Enumeração deriva os ids do contexto — a URI listada prova que o callback observou o mesmo valor.
    fields.notes.resolve = (_parent: unknown, _args: Record<string, unknown>, ctx: unknown) =>
      [1, 2].map((i) => ({ id: `m-${markerOf(ctx)}-${i}`, body: '' }))
    mutation.getFields().addNote.resolve = (_parent: unknown, _args: Record<string, unknown>, ctx: unknown) => ({
      id: 'n-new',
      body: `ctx=${markerOf(ctx)}`
    })
    return schema
  }

  /** Registra com (ou sem) contextValue e conecta um cliente in-memory — o consumidor real. */
  async function connectWithContext (schema: GraphQLSchema, contextValue?: unknown): Promise<Client> {
    const mcpServer = new McpServer({ name: 'context-plumbing', version: '0.0.1' })
    const registrationOptions: {
      schema: GraphQLSchema
      mcpServer: McpServer
      contextValue?: unknown
    } = { schema, mcpServer, ...(contextValue === undefined ? {} : { contextValue }) }
    schemaToMcp(registrationOptions)
    const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair()
    await mcpServer.connect(serverTransport)
    const client = new Client({ name: 'context-plumbing-client', version: '0.0.1' })
    await client.connect(clientTransport)
    return client
  }

  test('T003(a): tools de Query/Mutation devolvem aos resolvers o valor injetado via contextValue', async () => {
    const schema = buildContextAwareSchema()
    const client = await connectWithContext(schema, { marker: CONTEXT_MARKER })

    const queryRes = await client.callTool({ name: 'note', arguments: { id: '7' } })
    expect(queryRes.isError).toBeFalsy()
    const queryPayload = JSON.parse((queryRes.content as Array<{ type: string, text: string }>)[0].text)
    expect(queryPayload.note).toEqual({ id: '7', body: `ctx=${CONTEXT_MARKER}` })

    const mutationRes = await client.callTool({ name: 'add-note', arguments: { body: 'olá' } })
    expect(mutationRes.isError).toBeFalsy()
    const mutationPayload = JSON.parse((mutationRes.content as Array<{ type: string, text: string }>)[0].text)
    expect(mutationPayload.addNote.body).toBe(`ctx=${CONTEXT_MARKER}`)
  })

  test('T003(b): leitura template e enumeração observam o MESMO valor de contexto da troca', async () => {
    const schema = buildContextAwareSchema()
    const client = await connectWithContext(schema, { marker: CONTEXT_MARKER })

    // Leitura via §6 template (readResource → graphql() com contextValue).
    const read = await client.readResource({ uri: 'graphql://notes/9' })
    const contents = read.contents[0]
    expect('text' in contents).toBe(true)
    expect(JSON.parse(String((contents as { text: string }).text))).toEqual({
      id: '9',
      body: `ctx=${CONTEXT_MARKER}`
    })

    // Enumeração (collection list) derivada do MESMO valor — ids carregam o marcador.
    const listed = await client.listResources()
    const uris = listed.resources.map((r) => r.uri)
    expect(uris).toEqual(
      expect.arrayContaining([`graphql://notes/m-${CONTEXT_MARKER}-1`, `graphql://notes/m-${CONTEXT_MARKER}-2`])
    )
  })

  test('T003(c): omitir contextValue preserva byte-a-byte o comportamento atual (G-C3)', async () => {
    const schema = buildContextAwareSchema()
    const client = await connectWithContext(schema) // sem contexto algum

    const res = await client.callTool({ name: 'note', arguments: { id: '1' } })
    expect(res.isError).toBeFalsy()
    const payload = JSON.parse((res.content as Array<{ type: string, text: string }>)[0].text)
    // Fallback determinístico dos resolvers — contexto "fantasma" nunca aparece.
    expect(payload.note.body).toBe('ctx=ausente')

    const read = await client.readResource({ uri: 'graphql://notes/1' })
    const contents = read.contents[0]
    expect(JSON.parse(String((contents as { text: string }).text)).body).toBe('ctx=ausente')

    const listed = await client.listResources()
    expect(listed.resources.map((r) => r.uri)).not.toEqual(
      expect.arrayContaining([`graphql://notes/m-${CONTEXT_MARKER}-1`])
    )
  })
})
