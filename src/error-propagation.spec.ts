/**
 * US3 — Structured error propagation (T019; quickstart V3/V6).
 * Source of truth: contracts/error-contract.md (canonical envelope, closed enum and the 4
 * non-negotiable security rules) and data-model.md §6 (StructuredError.code/.message/.details?).
 * These tests pin what the MCP client sees — the same person reads quickstart V3 (validation
 * before execution) and V6 (no leaking of sensitive strings).
 *
 * Decisive security fact (justifies fixed messages instead of forwarding `GraphQLError.message`):
 * in graphql-js v17 an Error thrown by a resolver is wrapped via `ensureGraphQLError`, which
 * preserves the raw message verbatim (`new GraphQLError(originalError.message, { originalError })`).
 * Forwarding `error.message` to the client would therefore leak resolver secrets — Security Rule 1
 * of the contract overrides the Rule 2 permission. The deviation is documented in the T020 code.
 */

import { Client } from '@modelcontextprotocol/client'
import { InMemoryTransport, McpServer } from '@modelcontextprotocol/server'
import type { CallToolResult } from '@modelcontextprotocol/server'
import { buildSchema, GraphQLObjectType, GraphQLSchema } from 'graphql'
import { schemaToMcp } from './index'

// Mock hoisted neutro de versão para o export `graphql`:
// - jest.spyOn na propriedade do módulo NÃO funciona em graphql@16 (descritor não-configurável;
//   medido: "Cannot redefine property") — e o comportamento difere entre as séries suportadas;
// - um jest.fn de pass-through no factory seria dizimado pelo resetMocks global (implementação
//   removida antes de cada teste → chamada retornaria undefined).
// Por isso `graphql` é uma função plain que delega para a implementação real por padrão, com um
// gancho explícito (`__forceGraphqlRejection`) usado apenas pelos testes de falha catastrófica.
// Todos os demais exports permanecem reais — FR-003/SC-001.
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

/** Marker used as a secret value inside resolver-thrown errors (Security Rule 4). Deliberately
 *  NOT shaped like a real credential so secret scanners never flag this test fixture. */
const SENSITIVE_MARKER = 'SENSITIVE-FIXTURE-VALUE-9f3a2b'

/** Text content shape returned by the SDK in CallToolResult. */
type TextContent = Array<{ type: string, text: string }>

/** Connects an McpServer already fed by schemaToMcp to an in-memory Client (same pattern as the other suites). */
async function connectAfterRegister (schema: GraphQLSchema): Promise<{ client: Client }> {
  const mcpServer = new McpServer({ name: 'graphql-schema-to-mcp-test', version: '0.0.1' })
  schemaToMcp({ schema, mcpServer })
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair()
  await mcpServer.connect(serverTransport)
  const client = new Client({ name: 'test-client', version: '0.0.1' })
  await client.connect(clientTransport)
  return { client }
}

/** Attaches spyable resolvers to an object type (for "never executed" assertions). */
function attachSpyResolvers (
  schema: GraphQLSchema,
  typeName: string,
  resolvers: Record<string, (args: Record<string, unknown>) => unknown>
): void {
  const type = schema.getType(typeName)
  if (!(type instanceof GraphQLObjectType)) {
    throw new Error(`type ${typeName} missing from schema`)
  }
  for (const [fieldName, fn] of Object.entries(resolvers)) {
    type.getFields()[fieldName].resolve = jest.fn(
      (_parent: unknown, args: Record<string, unknown>, _context: unknown): unknown => fn(args)
    )
  }
}

/**
 * First text of a tool result. `client.callTool` returns a loosely typed SDK union
 * (`CallToolResult | { toolResult }`), hence the documented cast — the contract under test
 * guarantees exactly one content item in every path.
 */
function firstText (res: unknown): string {
  const content = (res as { content?: unknown }).content as TextContent | undefined
  if (content == null) {
    throw new Error('callTool response without content[]')
  }
  return content[0].text
}

describe('schemaToMcp — US3 error propagation (T019, quickstart V3/V6)', () => {
  test('V3: missing required argument → INVALID_INPUT with field=id BEFORE any GraphQL execution', async () => {
    const schema = buildSchema('type Todo { id: ID! title: String }\ntype Query { todo(id: ID!): Todo }')
    const spy = jest.fn((_args: Record<string, unknown>) => ({ id: 't1', title: null }))
    attachSpyResolvers(schema, 'Query', { todo: (args) => spy(args) })

    const { client } = await connectAfterRegister(schema)
    const res = await client.callTool({ name: 'todo', arguments: {} })

    // Canonical envelope on a single line + responsible field (data-model §6: safe details.field).
    expect(res.isError).toBe(true)
    expect(firstText(res)).toMatch(/^\[graphql-schema-to-mcp\] INVALID_INPUT: .+ \| field=id$/)
    // Strict validation intercepts before the executor: the GraphQL resolver never runs.
    expect(spy).not.toHaveBeenCalled()
  })

  test('V3: wrongly typed value (object where ID! expects a string) → INVALID_INPUT without execution', async () => {
    const schema = buildSchema('type Todo { id: ID! title: String }\ntype Query { todo(id: ID!): Todo }')
    const spy = jest.fn((_args: Record<string, unknown>) => ({ id: 't1', title: null }))
    attachSpyResolvers(schema, 'Query', { todo: (args) => spy(args) })

    const { client } = await connectAfterRegister(schema)
    const res = await client.callTool({ name: 'todo', arguments: { id: { $injected: 'object' } } })

    expect(res.isError).toBe(true)
    expect(firstText(res)).toMatch(/^\[graphql-schema-to-mcp\] INVALID_INPUT: .+ \| field=id$/)
    // The malformed value never reaches the GraphQL executor (it would coerce/error there instead).
    expect(spy).not.toHaveBeenCalled()
  })

  test('V6: resolver throwing a string marked as sensitive → EXECUTION_ERROR envelope without the secret', async () => {
    const schema = buildSchema('type Query { ping: String }')
    attachSpyResolvers(schema, 'Query', {
      ping: () => {
        throw new Error(`authentication failed for ${SENSITIVE_MARKER} at /etc/secrets/token`)
      }
    })

    const { client } = await connectAfterRegister(schema)
    const res = await client.callTool({ name: 'ping', arguments: {} })

    expect(res.isError).toBe(true)
    const text = firstText(res)
    expect(text).toMatch(/^\[graphql-schema-to-mcp\] EXECUTION_ERROR: .+$/)
    // Contract Rules 1 and 4: no internals — no secret, no stack/paths/raw JS messages.
    expect(text).not.toContain(SENSITIVE_MARKER)
    expect(text).not.toMatch(/stack|\.js\b|Error:|TypeError:/)
  })

  test('catastrophic failure (graphql() itself rejects) → safe envelope, raw JS error never reaches the client', async () => {
    const schema = buildSchema('type Query { ping: String }')
    attachSpyResolvers(schema, 'Query', { ping: () => 'pong' })

    const { client } = await connectAfterRegister(schema)
    // graphql() resolve com data-or-errors pelo contrato público, então o braço de catch protege só
    // contra catástrofes fora do controle da biblioteca: força uma rejeição via gancho explícito do
    // mock hoisted e fixa que o fallback emite o envelope seguro — nunca mensagens cruas/paths de JS.
    // Deliberate dynamic require: pins the module instance already replaced by the hoisted
    // jest.mock factory (test hook __forceGraphqlRejection) — a static import would obscure that.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const gql = require('graphql') as {
      __forceGraphqlRejection: (fn: (() => Promise<never>) | null) => void
    }
    gql.__forceGraphqlRejection(async () =>
      await Promise.reject(new Error(`SENSITIVE raw JS failure ${SENSITIVE_MARKER} /absolute/path/to/secret`))
    )

    try {
      const res = await client.callTool({ name: 'ping', arguments: {} })

      expect(res.isError).toBe(true)
      const text = firstText(res)
      expect(text).toMatch(/^\[graphql-schema-to-mcp\] EXECUTION_ERROR: .+$/)
      expect(text).not.toContain('SENSITIVE')
      expect(text).not.toContain(SENSITIVE_MARKER)
      expect(text).not.toContain('/absolute/path')
    } finally {
      gql.__forceGraphqlRejection(null)
    }
  })

  test('valid call executes normally (hardening does not break the happy path)', async () => {
    const schema = buildSchema('type Todo { id: ID! title: String }\ntype Query { todo(id: ID!): Todo }')
    attachSpyResolvers(schema, 'Query', {
      todo: (args) => ({ id: String(args.id), title: `item ${String(args.id)}` })
    })

    const { client } = await connectAfterRegister(schema)
    const res = await client.callTool({ name: 'todo', arguments: { id: 't1' } })

    expect(res.isError).toBeFalsy()
    expect(firstText(res)).toBe(JSON.stringify({ todo: { id: 't1', title: 'item t1' } }))
  })
})

describe('schemaToMcp — REGISTRATION_CONFLICT (T021)', () => {
  // schemaToMcp is synchronous and the SDK exposes no synchronous public introspection of
  // registered names, so detection happens via the SDK's own atomic duplicate check at
  // registration time; schema-to-mcp.ts converts it into the canonical envelope (contract
  // Rule 3: main-function errors for incorrect programmatic use are server-side diagnostics).

  test('external tool name collision → REGISTRATION_CONFLICT in canonical format, aborts before US2 artifacts', async () => {
    const schema = buildSchema('type Todo { id: ID! title: String }\ntype Query { todo(id: ID!): Todo }')
    const mcpServer = new McpServer({ name: 'external-owner', version: '0.0.1' })
    // Consumer pre-registered the very name schemaToMcp would publish (US2 artifacts would come
    // after tools — their absence proves the abort happens at detection time).
    mcpServer.registerTool('todo', { description: 'external tool' }, async (): Promise<CallToolResult> => ({
      content: [{ type: 'text', text: 'external' }]
    }))

    expect(() => schemaToMcp({ schema, mcpServer })).toThrow(
      /\[graphql-schema-to-mcp\] REGISTRATION_CONFLICT: tool 'todo'/
    )
  })

  test('external static resource URI collision → REGISTRATION_CONFLICT naming the colliding URI', async () => {
    const schema = buildSchema('type Todo { id: ID! title: String }\ntype Query { todos: [Todo!] }')
    const mcpServer = new McpServer({ name: 'external-owner', version: '0.0.1' })
    // Static catalog resource for `Todo` would be published at exactly this URI (schema-mapping §6).
    mcpServer.registerResource(
      'todo',
      'graphql://types/todo',
      { description: 'external resource', mimeType: 'application/json' },
      async () => ({ contents: [] })
    )

    expect(() => schemaToMcp({ schema, mcpServer })).toThrow(
      /\[graphql-schema-to-mcp\] REGISTRATION_CONFLICT: resource 'graphql:\/\/types\/todo'/
    )
  })
})
