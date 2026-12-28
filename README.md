# graphql-schema-to-mcp

[![en](https://img.shields.io/badge/lang-en-red.svg)](README.md) [![pt-br](https://img.shields.io/badge/lang-pt--br-green.svg)](README.pt-br.md)

Read this document in other languages: [🇺🇸 English](README.md) | [🇧🇷 Português (pt-BR)](README.pt-br.md)

[![npm version](https://badge.fury.io/js/graphql-schema-to-mcp.svg)](http://badge.fury.io/js/graphql-schema-to-mcp)
[![License](https://img.shields.io/npm/l/graphql-schema-to-mcp.svg)](https://www.npmjs.com/package/graphql-schema-to-mcp) 
[![npm](https://img.shields.io/npm/dt/graphql-schema-to-mcp.svg)](https://www.npmjs.com/package/graphql-schema-to-mcp)

Bridge that exposes GraphQL schemas as tools for
[Model Context Protocol](https://modelcontextprotocol.io/) clients. The idea is that each MCP
tool is derived deterministically from the Query/Mutation fields of a GraphQL schema, with
inputs validated by JSON Schema derived from the GraphQL types.

## Usage

The public API has a single entry point: `schemaToMcp()`. Pass it your `GraphQLSchema` and an
`McpServer`, and every Query/Mutation field becomes an MCP tool — no manual tool declarations.

### Quickstart (stdio)

```ts
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { graphql } from 'graphql';
import { schemaToMcp } from 'graphql-schema-to-mcp';

const schema = graphql`... or buildSchema(...) ...`; // your GraphQL schema, with resolvers

const mcpServer = new McpServer({ name: 'my-bridge', version: '1.0.0' });
schemaToMcp({ schema, mcpServer });

await mcpServer.connect(new StdioServerTransport());
```

That's it. Any MCP client connecting over stdio will discover one tool per Query/Mutation field.

### What `schemaToMcp()` does

- **Derivation**: every field of the root `Query` and `Mutation` types is registered as an MCP
  tool (internal `__`-prefixed fields are skipped). The schema itself is never mutated.
- **Deterministic naming**: tool names are kebab-case (`createTodo` → `create-todo`). Names
  collide deterministically resolved with ordinal suffixes (`-2`, `-3`, …) in stable visitation
  order (type map walked alphabetically), so the same schema always produces the same tools.
- **Descriptions preserved**: SDL docstrings become tool descriptions; fields without one get a
  fallback like `Query: greet` / `Mutation: createTodo`.
- **Validated inputs**: every argument is validated against a zod schema derived from the GraphQL
  types (scalars, enums, lists, non-nulls, SDL defaults) *before* execution — an invalid call fails
  with a structured `INVALID_INPUT` envelope naming the offending field instead of reaching a
  resolver. Omitted arguments fall back to their SDL defaults.
- **Execution**: each tool call runs the corresponding `query`/`mutation` document against your
  schema and returns `JSON.stringify(data)` as text content. GraphQL failures never leak stack
  traces or raw resolver messages: they surface as a single-line envelope with `isError: true`
  (`[graphql-schema-to-mcp] EXECUTION_ERROR: ...`; codes are the closed set
  `INVALID_INPUT`, `SCHEMA_ERROR`, `EXECUTION_ERROR`, `REGISTRATION_CONFLICT`).
- **Type catalog & resource URIs**: object, enum, union and interface types are also published as
  MCP resources at `graphql://types/<name>`; types carrying an `id: ID!` field plus a matching
  single-`ID!` query get parametrized templates (`graphql://todos/{id}`), with list enumeration
  when an equivalent query exists.

The normative rules behind this summary live in
[`specs/001-schema-to-mcp/contracts/schema-mapping.md`](specs/001-schema-to-mcp/contracts/schema-mapping.md);
the error envelope contract is specified in [`error-contract.md`](specs/001-schema-to-mcp/contracts/error-contract.md)
and the public API surface in [`public-api.md`](specs/001-schema-to-mcp/contracts/public-api.md).

### Example tools from a demo schema

Given this SDL:

```graphql
type Todo {
  id: ID!
  title: String!
  completed: Boolean!
}

type Query {
  """Returns a personalized greeting."""
  greet(name: String!): String!
  todo(id: ID!): Todo
}

type Mutation {
  createTodo(title: String!, completed: Boolean = false): Todo
}
```

...a client sees three tools: `greet`, `todo` (from Query), and `create-todo` (from Mutation,
with `completed` defaulting to `false`). Calling them works as you'd expect from GraphQL — the
bridge just translates MCP tool calls into parameterized GraphQL execution.

### HTTP transport (Express)

For remote bridges, mount the server on any HTTP transport supported by the MCP SDK — for
example a stateless Streamable HTTP endpoint:

```ts
import express from 'express';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import { McpServer } from '@modelcontextprotocol/server';
import { schemaToMcp } from 'graphql-schema-to-mcp';

const schema = /* your GraphQL schema */;
const app = express();
app.use(express.json());

app.post('/mcp', async (req, res) => {
  try {
    const transport = new NodeStreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // stateless mode
      enableJsonResponse: true,
    });
    res.on('close', () => void transport.close());

    const mcpServer = new McpServer({ name: 'my-bridge', version: '1.0.0' });
    schemaToMcp({ schema, mcpServer });

    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch {
    res.status(500).end()
  }
});

app.listen(3000);
```

A full runnable version (with a self-verifying client) lives in
[`examples/express-http/`](examples/express-http/).

### Apollo Server (opt-in plugin)

If your app already hosts GraphQL with Apollo Server, you don't have to build the HTTP bridge
yourself: `apolloMcpPlugin()` attaches the MCP endpoint (`POST /mcp`, stateless Streamable HTTP) to
**an `http.Server` that you provide**, serving the tools and resources derived from the same schema
via `schemaToMcp`. Since feature 006 the plugin no longer opens a dedicated port — creating and
binding the server is always the caller's responsibility:

```ts
import http from 'node:http';
import { ApolloServer } from '@apollo/server';
import { startStandaloneServer } from '@apollo/server/standalone';
import { apolloMcpPlugin, type ApolloMcpContextFactory } from 'graphql-schema-to-mcp';

// Per-request context factory (feature 005): receives the raw IncomingMessage of each accepted
// POST /mcp and returns whatever value should become that request's GraphQL context.
const buildContext: ApolloMcpContextFactory = (req) => ({ token: req.headers['x-token'] });

// The caller creates AND owns this server: choose its port/host and close it when done —
// the plugin never binds or closes it for you.
const mcpServer = http.createServer();
await new Promise<void>((resolve) => mcpServer.listen(3001, resolve)); // your port of choice

const server = new ApolloServer({
  schema,
  plugins: [
    apolloMcpPlugin({
      httpServer: mcpServer, // REQUIRED — the only way to host the MCP endpoint
      serverName: 'my-app', // name reported by the internal McpServer
      context: buildContext, // optional — omit for pre-feature behavior
      // serverVersion: '1.2.3', // defaults to this package's version
    }),
  ],
});

const { url } = await startStandaloneServer(server, { listen: { port: 4000 } });
```

Guarantees (normative contract in
[`specs/006-external-httpserver/contracts/external-httpserver-plugin.md`](specs/006-external-httpserver/contracts/external-httpserver-plugin.md),
G-E1..G-E7; it replaces the serving guarantees of the 004 contract while the feature-005 context
contract remains fully in force):

- **Opt-in, zero side effects**: constructing the factory does nothing — every effect starts only at
  `serverWillStart`. Invalid options (including a stale `{ port }`) throw synchronously at
  factory-call time with the canonical envelope, before any side effect.
- **The server stays yours**: the plugin never calls `listen()` or `close()` on your `http.Server` —
  port, host, TLS and shutdown are exclusively yours. Shutdown is graceful: `drainServer()` resolves
  only after in-flight `POST /mcp` exchanges complete (accepted requests are never aborted), and the
  shutdown handlers are idempotent.
- **Existing routes untouched**: any request whose path isn't exactly `/mcp` is replayed to your
  server's original `'request'` listeners, in their original order, with the exact pre-attach
  behavior (unknown paths like `/mcp/x` are not intercepted when a handler exists).
- **Deterministic duplicate rejection**: attaching a second plugin instance to a server that already
  has `/mcp` attached aborts that startup with a canonical `SCHEMA_ERROR` (`field=httpServer`) — no
  double execution, no non-deterministic handler order.
- **Same mapping, same transport**: every request gets a fresh stateless transport + `McpServer`
  built by `schemaToMcp`, so discovery has exact parity with the library's mapping rules and invalid
  input yields the single-line canonical envelope (no stack traces). The behavior of `POST /mcp` is
  identical to what feature 004 established.
- **Known limitation**: hot reload of schema changes is not supported — restart the process to pick
  up schema edits (deliberately out of scope for this feature).

> **Breaking change (MAJOR, feature 006)**: the `port` option was removed from the public surface —
> there is no fallback that opens a port. TypeScript consumers fail at compile time; untyped
> JavaScript callers passing `{ port }` receive a synchronous canonical `SCHEMA_ERROR`
> (`field=port`) with an actionable migration message pointing to `httpServer`. Migrate by creating
> your own `http.Server`, binding it where you want `/mcp` served, and passing it as `httpServer`.

A full runnable version lives in [`examples/apollo-server/`](examples/apollo-server/) — its client
sends an `x-token` header and asserts the resolver echo (plus a no-header control connection).

### Per-request context (`context`, feature 005)

The optional `context` option behaves like Express middleware's `context`: a per-request factory
whose result becomes the GraphQL context for **all** tools and resources executed during that one
HTTP request. Contract in
[`specs/005-apollo-plugin-context/contracts/plugin-context.md`](specs/005-apollo-plugin-context/contracts/plugin-context.md):

- **Computed once per request**: with `context` declared, the factory is invoked exactly once per
  accepted `POST /mcp` (after route/method guards and JSON-body validation, before transport/McpServer
  creation). Sync and async factories are both supported (the result is awaited). Omitting it keeps
  the exact pre-feature behavior — no "ghost" context is invented.
- **Isolated across requests**: concurrent requests never share or cross context values; each gets
  its own computed value.
- **Fail fast, no leakage**: a non-function `context` throws the canonical `SCHEMA_ERROR` envelope
  (`field=context`) at factory-call time — before anything is attached to your server. If the
  factory itself fails, clients receive only a fixed-message `EXECUTION_ERROR` envelope; whatever
  the error carries (tokens are the typical case) is never logged or exposed.

The factory type is exported as `ApolloMcpContextFactory` so TypeScript consumers can type their
context value precisely.

A full runnable version lives in [`examples/apollo-server/`](examples/apollo-server/) — its client
sends an `x-token` header and asserts the resolver echo (plus a no-header control connection).

### Runnable examples

The [`examples/`](examples/) directory contains three self-verifying stories — each `server.ts` +
`client.ts` pair runs end-to-end, and the client exits non-zero on any mismatch:

| Story | What it demonstrates | How to run |
| --- | --- | --- |
| [`quickstart-stdio/`](examples/quickstart-stdio/) | Minimal stdio server; tool discovery + calls (incl. SDL defaults) | `npm run example` |
| [`express-http/`](examples/express-http/) | Stateless Streamable HTTP MCP server on Express | terminal 1: `npm run example:http:server`<br>terminal 2: `npm run example:http:client` |
| [`apollo-server/`](examples/apollo-server/) | Apollo Server v6 hosts GraphQL; the opt-in plugin attaches MCP tools/resources to a caller-owned `http.Server` with Apollo-owned lifecycle and per-request `x-token` context echoed by a resolver | terminal 1: `npm run example:apollo`<br>terminal 2: `npm run example:apollo:client` |

They compile via `tsconfig.examples.json` (output in `dist-examples/`) and import the library
directly from `src/`, so no packaging step is needed.

## Stack

- **Runtime**: Node.js, CommonJS modules (`"type": "commonjs"` in `package.json`).
  There is no `engines` field; the current dependencies require Node `^22 || ^24 || >=26`.
- **Language**: TypeScript, compiled to `dist/` (see [Getting started](#getting-started)).
- **Peer dependencies** (`graphql-schema-to-mcp` itself): `graphql`, `@modelcontextprotocol/server`,
  `@modelcontextprotocol/client`, `@modelcontextprotocol/node` (Node Streamable HTTP transport),
  `zod` and `@apollo/server` — declared under `peerDependencies` so the host app keeps a single
  shared copy (no duplicate `graphql` instances). Note: `@apollo/server` is only needed for **types** —
  `src/` imports it exclusively as types in `src/apollo/plugin.ts` (erased at compile time; pinned
  by the static guard in `src/apollo/optin.spec.ts`), so the published bundle keeps zero value
  dependency on it. Consumers never need Apollo installed to use the bridge itself.
- **Dev dependencies**: Jest + ts-jest + TypeScript; `express` is used by the examples/tests only —
  never at runtime of the published package.

## GraphQL-JS compatibility

- **Supported range**: `graphql >=16 <18`, declared in the package's `peerDependencies` field; the
  minimum accepted series is 16.x.
- **Validated series** (full test suite executed in isolated per-series installs, 100% passing with
  ≥95% coverage): **16** (validated at 16.15.0) and **17** (validated at 17.1.0). The list is
  closed: a new series joins only after validation by the CI matrix
  (`.github/workflows/test-matrix.yml`).
- Versions **below 16 are not supported**. Because `graphql` is declared as a peer dependency
  (`>=16 <18`), an out-of-range install now fails resolution loudly (npm ERESOLVE conflict) instead
  of silently hoisting a second, nested graphql copy alongside yours — unless the consumer bypasses
  resolution with `--legacy-peer-deps`, which restores the old silent double-install behavior. Align
  your `graphql` to `>=16 <18` before installing this package. No runtime version check exists.
- The runnable **examples** stay pinned to the current series (17): their tsconfig resolves GraphQL
  types through `index.d.mts`, a declaration file that does not exist in graphql@16.

## Getting started

```bash
npm install
```

| Script                 | What it does                                                  |
| ---------------------- | --------------------------------------------------------------- |
| `npm run build`        | Compiles `src/` to `dist/` (declarations + source maps)          |
| `npm test`             | `jest --runInBand --no-cache --forceExit --coverage`            |
| `npm run build:example`| Compiles `examples/` to `dist-examples/`                         |
| `npm run example`      | Builds examples and runs the stdio quickstart (server + client)  |
| `npm run example:http:server` | Runs the Express HTTP MCP server (port 3000, override with `PORT`) |
| `npm run example:http:client` | Runs the HTTP client that verifies the server           |
| `npm run example:apollo` | Builds examples and runs Apollo Server v6 + the MCP plugin attached to a caller-owned `http.Server` (GraphQL on 4000, MCP on 3001; override with `GRAPHQL_PORT`/`MCP_PORT`) |
| `npm run example:apollo:client` | Runs the client that verifies discovery parity, a real call and the per-request `x-token` context echo against the Apollo-hosted schema |

## Tests

The Jest configuration lives inside `package.json` (there is no `jest.config.*` file). Details:

- **Where to put tests**: the discovery regex is `(test|src|__test__)/.*\.(spec|test)\.(js|ts)$`.
  A top-level `tests/` directory is **not** picked up; use `src/`, `test/`, or `__test__/`.
- **Minimum 95% coverage** on statements, branches, functions, and lines
  (`coverageThreshold.global`). Partial coverage fails the whole suite.
- `resetMocks: true` and `clearMocks: true` are global — reconfigure mocks inside each test;
- `testTimeout: 30000`;
- the `jest-junit` reporter generates `junit.xml` (already gitignored), as does `coverage/`.

## Spec-driven development (Spec Kit)

The project uses [Spec Kit](https://github.com/github/spec-kit) with OpenCode integration. The
full flow (`specify → plan → tasks → implement`) has manual review gates between stages:

| Stage               | Command             | Main output                                          |
| ------------------- | --------------------| ---------------------------------------------------- |
| Specify             | `/speckit.specify`    | `specs/NNN-<slug>/spec.md`                            |
| Clarify             | `/speckit.clarify`    | updates the specification                             |
| Plan                | `/speckit.plan`       | `plan.md`, `research.md`, `data-model.md`, `quickstart.md` |
| Manage tasks        | `/speckit.tasks`      | `specs/NNN-<slug>/tasks.md`                            |
| Analyze consistency | `/speckit.analyze`    | non-destructive report across artifacts               |
| Implement           | `/speckit.implement`  | code, following `tasks.md`                             |

The command definitions live in `.opencode/commands/` and the support scripts in
`.specify/scripts/bash/`. Feature numbering is **sequential** — every new feature becomes
`specs/NNN-<slug>/`. Contracts under `contracts/` (public API, schema mapping) are the normative
reference for behavior.

## Project principles

The normative source is the constitution at [`.specify/memory/constitution.md`](.specify/memory/constitution.md),
which takes precedence over other conventions in case of conflict. Summary of the four principles:

1. **GraphQL schema as single source of truth** — every MCP tool must be derived from and
   traceable to the schema, with a documented and deterministic mapping.
2. **MCP protocol compliance** — inputs validated by JSON Schema derived from GraphQL types;
   structured errors without leaking stack traces or credentials to the client.
3. **Mandatory TDD (non-negotiable)** — red → green → refactor cycle in every implementation,
   including contract tests for schema-derived tools.
4. **Simplicity and minimal dependencies (YAGNI)** — no capability beyond the bridge's core
   purpose without documented justification; every external dependency must have a clear role
   in the main flow.

Additional relevant constraints: secrets (GraphQL tokens, API keys) only via environment
variables or local config outside version control, and published tool/resource names are stable
— renaming them is treated as an incompatible change (MAJOR).

## Language

- **English**: these documents, code comments, and narrative artifacts going forward.
- **Portuguese (pt-BR)**: a manual mirror of this document at `README.pt-br.md`, kept as a
  translation for readers. `README.md` is the source of truth; when its English content changes,
  update the translation too. The badge pattern follows
  [`jonatasemidio/multilanguage-readme-pattern`](https://github.com/jonatasemidio/multilanguage-readme-pattern)
  (file naming per W3C/IANA language tags).

Identifiers in code (variables, classes, functions, endpoints) and technical IDs
such as `FR-001`, `SC-001`, `T001` stay in English / standard format.

Note: previously, narrative artifacts and code comments were written in Brazilian Portuguese;
that rule is now superseded — English takes over. Technical IDs remain in their original form
regardless. Note also that some existing files (including older Spec Kit artifacts under
`.specify/presets/`) still carry pt-BR text.

Standard editor formatting (see [`.editorconfig`](.editorconfig)): 2 spaces, `LF` line endings,
no trailing whitespace, newline at end of file.

## License

The `license` field in `package.json` indicates **ISC**. The `LICENSE` file referenced in source
headers does not exist yet in the repository.

## Contributing

All new work enters through the Spec Kit flow, with TDD and the review gates described above.
See [`.specify/memory/constitution.md`](.specify/memory/constitution.md) for the constitution
amendment rules (MAJOR/MINOR/PATCH).

## Author

Bruno Carvalho de Araujo — <brunocarvalhoderaraujo@gmail.com>

## References and inspiration

- [charlypoly/graphql-to-json-schema](https://github.com/charlypoly/graphql-to-json-schema)
