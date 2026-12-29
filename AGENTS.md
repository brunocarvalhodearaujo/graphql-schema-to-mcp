# AGENTS.md — graphql-schema-to-mcp

GraphQL → MCP bridge. Node.js CommonJS (`"type": "commonjs"`), TypeScript, Jest.
The MCP implementation is the official `@modelcontextprotocol` 2.x family: `@modelcontextprotocol/server`
and `@modelcontextprotocol/client` are peer dependencies (host app controls the versions; npm
auto-installs missing peers for consumers); the legacy single-package MCP SDK
(v1.x) was removed by feature 002. The normative v1→v2 import mapping for this family is
documented in `specs/002-mcp-sdk-v2-migration/contracts/import-mapping.md`.

**Mandatory rule**: whenever performing any code-modification activity in this project (new features, bug fixes, refactors, or edits to existing logic), load and follow the skill `.agents/skills/standard-style/` — read `SKILL.md` + `REFERENCE.md`, and use the resources under `templates/` and `config/` as needed. Do not skip these steps even for small changes; in case of conflict with `.specify/memory/constitution.md`, the constitution prevails (justify any override explicitly).

## Current toolchain state

The repository is fully configured and verified green (as of feature 004):

- `tsconfig.json` exists (`target` ES2022, `module` commonjs, `strict`, `"types": ["jest", "node"]`;
  `rootDir: ./src` → `outDir: ./dist`). `tsconfig.examples.json` extends it for the examples tree.
- `npm run build`, `npm test` (coverage threshold ≥95% enforced globally) and `npm run build:example`
  all pass on the current dependency set.
- The peer dependency `graphql` is declared as `>=16 <18` (feature `003-graphql-16-compat`):
  minimum series 16, validated series `[16, 17]` — full suite per series in isolated installs via
  `.github/workflows/test-matrix.yml` (the workflow pins graphql as a regular dependency and, on
  non-current-series jobs under `--legacy-peer-deps`, installs the remaining peers explicitly). Examples remain pinned to the current series (17) because
  `tsconfig.examples.json` resolves GraphQL types through `index.d.mts`, which exists only from v17.

## Apollo integration (feature 004) — opt-in, structural contract

- `apolloMcpPlugin(options?)` plus its types (`ApolloServerPluginLike`, `ApolloMcpPluginOptions`)
  are exported from the public barrel `src/index.ts`; implementation lives in
  `src/apollo/{options,listener,plugin}.ts`. It exposes the same tools/resources `schemaToMcp()`
  derives from a schema, over a dedicated stateless HTTP listener (`POST /mcp`).
- **`@apollo/server` usage in `src/` is type-only and confined to `src/apollo/plugin.ts`** (rule
  revised by maintainer decision, commit `007d3a0`; original structural ban was research D2 in
  `specs/004-apollo-server-plugin/`). The factory return type is the package's `ApolloServerPlugin`
  via `import { type ApolloServerPlugin }` — erased at compile time, so the published bundle keeps
  zero value dependency on the package. The static guard in `src/apollo/optin.spec.ts` (scans
  non-spec `src/**/*.ts`) pins exactly this one exception: any other file importing the package, or
  a value import anywhere, fails the suite. Never widen the exception list without an explicit
  maintainer decision.
- **TS2719 gotcha — never import Apollo types into test files**: `graphql@17` ships two declaration
  trees (`index.d.ts` for CJS importers, `index.d.mts` for ESM importers) and TypeScript resolves
  `'graphql'` differently per importer context, producing two unrelated nominal `GraphQLSchema`
  identities in one program. Test doubles must therefore use local structural shapes with `as never`
  casts at the `serverWillStart` boundary (see the `fakeService`/`startListeners` helpers in
  `src/apollo/*.spec.ts`) instead of importing `GraphQLServerContext`.
- Contract shape: options are validated synchronously at factory call time; schema validation happens
  inside `serverWillStart`; the listener is bare `node:http` with `POST /mcp` only (other methods/paths
  → 405/404); each request gets a fresh stateless transport + `McpServer`; shutdown handlers are
  idempotent. See `contracts/apollo-plugin.md` for the normative guarantees.
- **Never add `--experimental-vm-modules` to the jest test script**: Apollo v6 is ESM-only and that
  flag breaks two existing suites (measured during feature 004). Real-Apollo integration proof lives in
  `examples/apollo-server/`, where plain Node runs `require(esm)` natively.

## Request context on the Apollo plugin (feature 005) — additive surface

- Optional `context?: ApolloMcpContextFactory` on `ApolloMcpPluginOptions` (plus its type export from
  the barrel) is computed **once per accepted POST /mcp request** — after the route/method guards and
  JSON-body validation, before transport/`McpServer` creation — in `src/apollo/listener.ts`, awaited
  so sync and async factories behave identically. See `specs/005-apollo-plugin-context/`.
- Threading is the ONLY delta to the feature-004 machinery: `contextValue?: unknown` rides along on
  `SchemaToMcpOptions` → `RegisterOperationToolsOptions`/`RegisterResourcesOptions` → every existing
  `graphql({…, contextValue})` call in `src/registration/{tools,resources}.ts`. No new mapping rules,
  no new transports, and `src/` still never imports `@apollo/server` (the `optin.spec.ts` static guard
  keeps passing unchanged — it is a quickstart exit criterion here too).
- Error semantics: non-function `context` throws the canonical `SCHEMA_ERROR` (`field=context`) at
  factory-call time; a failing factory surfaces to clients only as the fixed-message `EXECUTION_ERROR`
  envelope ("falha ao computar o contexto da requisição MCP") — its contents are never logged or exposed.
- Tests live in `src/apollo/context.spec.ts` (US1–US3 lifecycle, isolation under concurrency, leak pins)
  and extend `src/apollo/options.spec.ts` (synchronous validation). `examples/apollo-server/` now
  registers the plugin with an `x-token` factory whose echo the client asserts against real Apollo.

## Examples gotchas (`tsconfig.examples.json` / `dist-examples/`)

- The examples tsconfig pins the bare specifier `graphql` via `paths` to
  `node_modules/graphql/index.d.mts`. graphql@17 ships two identical declaration trees and TypeScript 6
  resolves `'graphql'` differently per importer format (CJS-style sources → `.d.ts`; the
  `@apollo/server` ESM-typed graph → `.d.mts`), which yields unrelated-duplicate nominal types
  (TS2719/TS2322) when both appear in one compilation. The pin is type-level only; do not remove it
  without reproducing that failure.
- Examples compile with `rootDir: "."`, so compiled modules land at `dist-examples/src/**` — a deeper
  layout than jest (`src/`) and the main build (`dist/`). Never locate repo-root files from `src/` with
  fixed relative jumps like `path.join(__dirname, '..', '..')`; use the bounded upward search shown in
  `src/apollo/options.ts`.

## Commands

- Tests: `npm test` (= `jest --runInBand --no-cache --forceExit --coverage`).
  - Single test: `npx jest src/<file>.spec.ts` or `npx jest -t "<name>"`.
  - Typecheck without emit: `npx tsc --noEmit` (main tree) / `npx tsc -p tsconfig.examples.json --noEmit` (examples).
- Lint: `npm run lint` (= `eslint src`) and `npm run lint:fix` (auto-fix) — Standard Style
  (JavaScript Standard via the official `eslint-config-standard` ruleset + `typescript-eslint`
  recommended layer), configured in the flat config `eslint.config.mjs` at the repo root. The suite
  must be lint-clean; `eslint-disable` overrides require an explanatory comment (constitution
  Principle V). Do not invent formatting commands beyond what `.editorconfig` dictates (2 spaces,
  LF, final newline).

## Jest gotchas (config lives inside `package.json`, no jest.config.* file)

- **Test discovery**: `testRegex: (test|src|__test__)/.*\.(spec|test)\.(js|ts)$`.
  A top-level directory named `tests/` is **not picked up** — tests must live in
  `src/`, `test/`, or `__test__/`. Placing them in `tests/` makes Jest run zero tests and exit
  with code 1 ("No tests found"), with no error message about the folder.
- **Coverage threshold**: `coverageThreshold.global` requires **95%** on statements,
  branches, functions, and lines. Partial coverage fails the entire suite — write tests that
  cover new modules from the start (which is already required by the constitution).
- `resetMocks: true` + `clearMocks: true` are global: mocks do not persist between tests,
  reconfigure inside each `test`.
- Reporters include `jest-junit` (generates `junit.xml`) and coverage in lcov/coverage — artifacts
  are already in `.gitignore`; do not commit them.

## Spec Kit (spec-driven development)

The project was initialized with Spec Kit (`speckit_version` 1.4.5, integration `opencode`,
pt-BR preset `speckit-ptbr` active). This changes the standard workflow:

- The constitution at `.specify/memory/constitution.md` **prevails over any other practice in
  case of conflict** — read it before implementing anything non-trivial.
- New features enter via `/speckit.*` commands (e.g.: `speckit.specify`, `speckit.plan`,
  `speckit.tasks`, `speckit.implement`). Definitions live in `.opencode/commands/`; support
  scripts are in `.specify/scripts/bash/` (sh, not bash-only).
- Feature numbering is **sequential**: each feature becomes `specs/NNN-<slug>/`. Do not create
  feature directories by hand with another scheme.
- `.specify/.gitignore` already excludes machine-local state (e.g.: `feature.json`) — do not
  force-commit those files.

## Domain constraints (from the constitution, verify before coding)

- **TDD is mandatory and non-negotiable**: test first (red), minimal implementation,
  then refactor keeping green. Applies to new features, bug fixes, and changes to existing logic.
- Every MCP tool/resource must be derived from and traceable to the GraphQL schema (types/queries/mutations);
  the schema→MCP mapping must be documented and deterministic.
- Inputs of each tool must be validated by JSON Schema derived from GraphQL types; structured
  errors without leaking stack traces or credentials to the client.
- Secrets (GraphQL tokens, API keys) only via environment variables/local config outside git —
  never committed nor logged.
- Published tool/resource names are stable: renaming is an incompatible change (MAJOR).
- YAGNI: no external dependency without a clear role in the main flow and minimal scope.

## Language

- Narrative artifacts (constitution, spec, plan, tasks) and code comments: **English**
  (this file was previously pt-BR; from here on, English takes over — see README.md).
- Identifiers (variables, classes, functions, endpoints) and technical IDs (`FR-001`, `T001`,
  `MUST`) remain in **English** / standard format.
