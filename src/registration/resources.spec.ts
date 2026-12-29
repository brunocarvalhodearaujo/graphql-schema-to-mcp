/**
 * Integration tests for type-derived MCP resources (T015 — US2, quickstart V4).
 * Source of truth: contracts/schema-mapping.md §6–§7, data-model.md TypeDescriptor/
 * MappingRegistry, research.md D7 and spec FR-005/FR-006 + Casos de Borda (colisão).
 *
 * Verification goes through the in-memory MCP client (the real consumer): what
 * listResources/listResourceTemplates/readResource expose is exactly the V4 "esperado".
 * Names published here are stable — renaming them is a MAJOR change (constitution).
 */

import { Client } from '@modelcontextprotocol/client'
import { InMemoryTransport, McpServer } from '@modelcontextprotocol/server'
import { buildSchema, GraphQLObjectType } from 'graphql'
import type { GraphQLSchema } from 'graphql'
import { schemaToMcp } from '../index'

// Mock hoisted neutro de versão — mesma estratégia de error-propagation.spec.ts: o export
// `graphql` não é spiable de forma estável entre as séries suportadas (descritor de propriedade
// difere entre graphql@16 e @17) e jest.fn persistido seria resetado pelo resetMocks global.
// Função plain com gancho explícito para o teste de falha catastrófica — FR-003/SC-001.
jest.mock('graphql', () => {
  const actual = jest.requireActual('graphql')
  const realGraphql = actual.graphql as (...args: unknown[]) => unknown
  let forced: ((...args: unknown[]) => unknown) | null = null
  return {
    ...actual,
    graphql: (...args: unknown[]) => (forced ?? realGraphql)(...args),
    __forceGraphqlRejection: (fn: ((...args: unknown[]) => unknown) | null) => {
      forced = fn
    }
  }
})

/** Extracts the text payload of a read response (the bridge always emits text; blob is unused). */
function textOf (read: Awaited<ReturnType<Client['readResource']>>): string {
  const content = read.contents[0]
  return 'text' in content ? String(content.text) : ''
}

/** Connects an McpServer already fed by schemaToMcp to an in-memory Client. */
async function connectAfterRegister (schema: GraphQLSchema): Promise<Client> {
  const mcpServer = new McpServer({ name: 'graphql-to-mcp-test', version: '0.0.1' })
  schemaToMcp({ schema, mcpServer })
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair()
  await mcpServer.connect(serverTransport)
  const client = new Client({ name: 'test-client', version: '0.0.1' })
  await client.connect(clientTransport)
  return client
}

/** Attaches resolvers to fields of an object type so read callbacks execute real data. */
function attachResolvers (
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
    fields[fieldName].resolve = (_parent: unknown, args: Record<string, unknown>): unknown => fn(args)
  }
}

describe('US2 — static resources per catalogable type (§6/§7)', () => {
  test('quickstart V4: object type gets static resource graphql://types/todo with structure JSON', async () => {
    const schema = buildSchema(`
      """A task entity."""
      type Todo { id: ID! name: String! }
      type Query { todo(id: ID!): Todo }
    `)

    const client = await connectAfterRegister(schema)
    const listed = await client.listResources()

    expect(listed.resources).toContainEqual({
      uri: 'graphql://types/todo',
      name: 'todo',
      description: 'A task entity.',
      mimeType: 'application/json'
    })

    const read = await client.readResource({ uri: 'graphql://types/todo' })
    expect(read.contents[0]).toMatchObject({ uri: 'graphql://types/todo', mimeType: 'application/json' })
    expect(JSON.parse(textOf(read))).toEqual({
      name: 'Todo',
      kind: 'OBJECT',
      description: 'A task entity.',
      fields: [
        { name: 'id', type: 'ID!' },
        { name: 'name', type: 'String!' }
      ]
    })
  })

  test('type without SDL description → deterministic fallback "Type: <name>" in the catalog', async () => {
    const schema = buildSchema('type Point { x: Int }')

    const client = await connectAfterRegister(schema)
    const listed = await client.listResources()

    expect(listed.resources).toContainEqual({
      uri: 'graphql://types/point',
      name: 'point',
      description: 'Type: Point',
      mimeType: 'application/json' // §7 metadata — same shape as the quickstart V4 assertion above
    })
  })

  test('enum, union and interface also enter the catalog with concrete values/members (§7, FR-005)', async () => {
    const schema = buildSchema(`
      enum Status { TODO DONE }
      union SearchResult = Todo | Book
      interface Node { id: ID! }
      type Todo implements Node { id: ID! }
      type Book implements Node { id: ID! }
      type Query { ping: String }
      type Mutation { noop: Boolean }
    `)

    const client = await connectAfterRegister(schema)
    const listed = await client.listResources()
    const uris = listed.resources.map((r) => r.uri)
    expect(uris).toEqual(
      expect.arrayContaining(['graphql://types/status', 'graphql://types/search-result', 'graphql://types/node'])
    )

    const statusRead = await client.readResource({ uri: 'graphql://types/status' })
    expect(JSON.parse(textOf(statusRead))).toMatchObject({ kind: 'ENUM', values: [{ name: 'TODO' }, { name: 'DONE' }] })

    const unionRead = await client.readResource({ uri: 'graphql://types/search-result' })
    expect(JSON.parse(textOf(unionRead))).toMatchObject({ kind: 'UNION', members: ['Book', 'Todo'] })

    const interfaceRead = await client.readResource({ uri: 'graphql://types/node' })
    expect(JSON.parse(textOf(interfaceRead))).toMatchObject({ kind: 'INTERFACE', implementations: ['Book', 'Todo'] })
  })
})

describe('US2 — resource templates only when the §6 heuristic holds (FR-006)', () => {
  test('quickstart V4: id: ID! + Query.todo(id: ID!) → template graphql://todos/{id} readable by id', async () => {
    const schema = buildSchema(`
      """A task entity."""
      type Todo { id: ID! name: String! }
      type Query { todo(id: ID!): Todo }
    `)
    attachResolvers(schema, 'Query', {
      todo: (args) => ({ id: args.id, name: `Task ${String(args.id)}` })
    })

    const client = await connectAfterRegister(schema)

    const templates = await client.listResourceTemplates()
    expect(templates.resourceTemplates).toContainEqual({
      name: 'todos',
      uriTemplate: 'graphql://todos/{id}',
      description: 'A task entity.',
      mimeType: 'application/json'
    })

    const read = await client.readResource({ uri: 'graphql://todos/42' })
    expect(read.contents[0]).toMatchObject({ uri: 'graphql://todos/42', mimeType: 'application/json' })
    expect(JSON.parse(textOf(read))).toEqual({ id: '42', name: 'Task 42' })
  })

  test('no list query → template registered with list undefined (enumerated URIs never appear)', async () => {
    const schema = buildSchema(`
      type Todo { id: ID! }
      type Query { todo(id: ID!): Todo }
    `)
    attachResolvers(schema, 'Query', { todo: (args) => ({ id: args.id }) })

    const client = await connectAfterRegister(schema)
    const listed = await client.listResources()

    expect(listed.resources.map((r) => r.uri)).toEqual(['graphql://types/todo'])
  })

  test('zero-arg collection query → template lists enumerable URIs of the first page', async () => {
    const schema = buildSchema(`
      type Todo { id: ID! }
      type Query { todo(id: ID!): Todo, todos: [Todo!]!, singleton: Todo }
    `)
    attachResolvers(schema, 'Query', {
      todo: (args) => ({ id: args.id }),
      todos: () => [{ id: '1' }, { id: '2' }]
    })

    const client = await connectAfterRegister(schema)
    const listed = await client.listResources()

    // `singleton` is a non-list zero-arg query: detection skips it, only `todos` enumerates.
    expect(listed.resources.map((r) => r.uri)).toEqual(
      expect.arrayContaining(['graphql://todos/1', 'graphql://todos/2'])
    )
  })

  test('failing collection query degrades gracefully → no enumerated URIs, no leaked internals', async () => {
    const schema = buildSchema(`
      type Todo { id: ID! }
      type Query { todo(id: ID!): Todo, todos: [Todo!]! }
    `)
    attachResolvers(schema, 'Query', {
      todo: (args) => ({ id: args.id }),
      todos: () => {
        throw new Error('SENSITIVE listing credentials')
      }
    })

    const client = await connectAfterRegister(schema)
    const listed = await client.listResources()

    expect(listed.resources.map((r) => r.uri)).toEqual(['graphql://types/todo'])
  })

  test('collection query with required arguments is NOT an enumerable equivalent → list stays undefined', async () => {
    const schema = buildSchema(`
      type Todo { id: ID! }
      type Query { todo(id: ID!): Todo, todos(limit: Int!): [Todo!]!, allTodos: [Todo] }
    `)
    attachResolvers(schema, 'Query', { todo: (args) => ({ id: args.id }) })

    const client = await connectAfterRegister(schema)
    const listed = await client.listResources()

    // `todos(limit:)` has required args; `allTodos` lists nullable elements — neither is a
    // documented enumerable equivalent (§6), so no enumerated URIs appear.
    expect(listed.resources.map((r) => r.uri)).toEqual(['graphql://types/todo'])
  })

  test('object type without an id field → static only, no template (heuristic part 1 fails)', async () => {
    const schema = buildSchema(`
      type Author { name: String }
      type Query { author(id: ID!): Author }
    `)

    const client = await connectAfterRegister(schema)
    const listed = await client.listResources()
    const templates = await client.listResourceTemplates()

    expect(listed.resources.map((r) => r.uri)).toEqual(['graphql://types/author'])
    expect(templates.resourceTemplates).toHaveLength(0)
  })

  test('id field of another type (or not ID!) → no template, static only', async () => {
    const schema = buildSchema(`
      type Thing { id: String! }
      type Query { thing(id: ID!): Thing }
    `)

    const client = await connectAfterRegister(schema)
    const listed = await client.listResources()
    const templates = await client.listResourceTemplates()

    expect(listed.resources.map((r) => r.uri)).toEqual(['graphql://types/thing'])
    expect(templates.resourceTemplates).toHaveLength(0)
  })

  test('nullable id field (id: ID, not ID!) → no template', async () => {
    const schema = buildSchema(`
      type Note { id: ID }
      type Query { note(id: ID!): Note }
    `)

    const client = await connectAfterRegister(schema)
    const templates = await client.listResourceTemplates()

    expect(templates.resourceTemplates).toHaveLength(0)
  })

  test('query with more than one argument → no template (unique id argument required)', async () => {
    const schema = buildSchema(`
      type Post { id: ID! }
      type Author { name: String }
      type Query { post(id: ID!, draft: Boolean): Post, author(id: ID!): Author }
    `)

    const client = await connectAfterRegister(schema)
    const templates = await client.listResourceTemplates()

    expect(templates.resourceTemplates).toHaveLength(0)
  })

  test('query argument not compatible with ID → no template', async () => {
    const schema = buildSchema(`
      type Post { id: ID! }
      type Query { post(slug: String!): Post }
    `)

    const client = await connectAfterRegister(schema)
    const templates = await client.listResourceTemplates()

    expect(templates.resourceTemplates).toHaveLength(0)
  })

  test('query returning a list (not the object itself) → no template', async () => {
    const schema = buildSchema(`
      type Post { id: ID! }
      type Query { posts(id: ID!): [Post!]! }
    `)

    const client = await connectAfterRegister(schema)
    const templates = await client.listResourceTemplates()

    expect(templates.resourceTemplates).toHaveLength(0)
  })

  test('several id-querying candidates → deterministic alphabetical-first query field is used for reading', async () => {
    const schema = buildSchema(`
      type Todo { id: ID! marker: String }
      type Query { todo(id: ID!): Todo, alphaTodo(id: ID!): Todo }
    `)
    attachResolvers(schema, 'Query', {
      todo: () => ({ id: 'x', marker: 'plain-todo' }),
      alphaTodo: () => ({ id: 'x', marker: 'from-alpha' })
    })

    const client = await connectAfterRegister(schema)
    const read = await client.readResource({ uri: 'graphql://todos/x' })

    expect(JSON.parse(textOf(read))).toMatchObject({ marker: 'from-alpha' })
  })

  test('zero-arg collection query of a different or non-object type never enumerates the target', async () => {
    const schema = buildSchema(`
      type Todo { id: ID! }
      type Other { x: String }
      type Query { todo(id: ID!): Todo, listOthers: [Other!]!, listStrings: [String!]!, todos: [Todo!]! }
    `)
    attachResolvers(schema, 'Query', {
      todo: (args) => ({ id: args.id }),
      todos: () => [{ id: '9' }]
      // listOthers/listStrings have no resolvers — detection must reject them BEFORE any
      // execution (§6): a wrong-type collection query is not an enumerable equivalent.
    })

    const client = await connectAfterRegister(schema)
    const listed = await client.listResources()

    expect(listed.resources.map((r) => r.uri).sort()).toEqual([
      'graphql://todos/9',
      'graphql://types/other',
      'graphql://types/todo'
    ])
  })

  test('schema without a Query root → static catalog still produced, no template possible', async () => {
    // graphql-js allows constructing schemas without a query root; detection must degrade
    // gracefully instead of crashing (no candidates ⇒ heuristic can never hold).
    const schema = buildSchema('type Todo { id: ID! name: String }')

    const client = await connectAfterRegister(schema)
    const listed = await client.listResources()
    const templates = await client.listResourceTemplates()

    expect(listed.resources.map((r) => r.uri)).toEqual(['graphql://types/todo'])
    expect(templates.resourceTemplates).toHaveLength(0)
  })
})

describe('US2 — safe EXECUTION_ERROR envelope on failed reads (§6)', () => {
  test('query resolves null → structured "resource not found", never a bare JSON null', async () => {
    const schema = buildSchema(`
      type Todo { id: ID! }
      type Query { todo(id: ID!): Todo }
    `)
    attachResolvers(schema, 'Query', { todo: () => null })

    const client = await connectAfterRegister(schema)
    const read = await client.readResource({ uri: 'graphql://todos/404' })

    expect(textOf(read)).toBe('[graphql-schema-to-mcp] EXECUTION_ERROR: resource not found')
  })

  test('resolver throwing a sensitive error → safe envelope without leaking the message', async () => {
    const schema = buildSchema(`
      type Todo { id: ID! }
      type Query { todo(id: ID!): Todo }
    `)
    attachResolvers(schema, 'Query', {
      todo: () => {
        throw new Error('SENSITIVE database credentials at /secret/path')
      }
    })

    const client = await connectAfterRegister(schema)
    const read = await client.readResource({ uri: 'graphql://todos/1' })
    const text = textOf(read)

    expect(text).toBe('[graphql-schema-to-mcp] EXECUTION_ERROR: resource not found')
    expect(text).not.toContain('SENSITIVE')
    expect(text).not.toContain('/secret/path')
  })

  test('catastrophic failure (graphql() itself rejects) → safe envelope, raw JS error never reaches the client', async () => {
    const schema = buildSchema(`
      type Todo { id: ID! }
      type Query { todo(id: ID!): Todo }
    `)
    attachResolvers(schema, 'Query', { todo: (args) => ({ id: args.id }) })

    const client = await connectAfterRegister(schema)
    // graphql() resolve com data-or-errors pelo contrato público, então o braço de catch do callback
    // de leitura protege só contra catástrofes fora do controle da biblioteca: força uma rejeição via
    // gancho explícito do mock hoisted e fixa que o fallback emite o envelope seguro — nunca mensagens
    // cruas/paths de JS.
    // Deliberate dynamic require: pins the module instance already replaced by the hoisted
    // jest.mock factory (test hook __forceGraphqlRejection) — a static import would obscure that.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const gql = require('graphql') as {
      __forceGraphqlRejection: (fn: (() => Promise<never>) | null) => void
    }
    gql.__forceGraphqlRejection(async () => await Promise.reject(new Error('SENSITIVE raw JS failure /absolute/path/to/secret')))

    try {
      const read = await client.readResource({ uri: 'graphql://todos/7' })
      const text = textOf(read)

      expect(text).toBe('[graphql-schema-to-mcp] EXECUTION_ERROR: could not read resource')
      expect(text).not.toContain('SENSITIVE')
      expect(text).not.toContain('/absolute/path')
    } finally {
      gql.__forceGraphqlRejection(null)
    }
  })
})

describe('US2 — deterministic name collision resolution (data-model regra 4, never silent)', () => {
  test('types whose kebab-case names collide → ordinal suffixes on both static names and URIs', async () => {
    const schema = buildSchema(`
      type TodoItem { id: ID! }
      type todo_item { id: ID! }
      type Query { a(id: ID!): TodoItem, b(id: ID!): todo_item }
    `)

    const client = await connectAfterRegister(schema)
    const listed = await client.listResources()
    const uris = listed.resources.map((r) => r.uri).sort()

    expect(uris).toEqual(['graphql://types/todo-item', 'graphql://types/todo-item-2'])
    expect(listed.resources.map((r) => r.name).sort()).toEqual(['todo-item', 'todo-item-2'])
  })

  test('templates of colliding types get distinct URIs derived from the same ordinal space', async () => {
    const schema = buildSchema(`
      type TodoItem { id: ID! }
      type todo_item { id: ID! }
      type Query { a(id: ID!): TodoItem, b(id: ID!): todo_item }
    `)

    const client = await connectAfterRegister(schema)
    const templates = await client.listResourceTemplates()
    const patterns = templates.resourceTemplates.map((t) => t.uriTemplate).sort()
    const names = templates.resourceTemplates.map((t) => t.name).sort()

    // Ordenação lexicográfica de strings: '-'(45) < '/'(47), logo a variante ordinal
    // "todo-items-2/{id}" é classificada ANTES de "todo-items/{id}".
    expect(patterns).toEqual(['graphql://todo-items-2/{id}', 'graphql://todo-items/{id}'])
    expect(names).toEqual(['todo-items', 'todo-items-2'])
  })
})
