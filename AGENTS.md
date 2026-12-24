# AGENTS.md — graphql-schema-to-mcp

GraphQL → MCP bridge. Node.js CommonJS (`"type": "commonjs"`), TypeScript, Jest.
Early-stage repository: the only runtime dependency is `graphql` (no MCP SDK);
`src/index.ts` contains only the license header and an `export {}`.

## Current toolchain state (read this before trusting the scripts)

The repository does not have a `tsconfig.json` yet. Verified consequences:

- `npm run build` (`tsc`) prints help / version and **fails with exit 1** — it compiles nothing.
- `npm test` **fails to compile** the tests: without a tsconfig, ts-jest emits
  `TS2593: Cannot find name 'describe' / 'expect'`, even though `@types/jest` is installed.
- Before writing or validating code, create a `tsconfig.json` with `"types": ["jest", "node"]`
  (and `esModuleInterop`/`strict`); that makes ts-jest compile and the tests pass.

Do not assume that build, typecheck, or the test suite are green: today none of the three run.

## Commands

- Tests: `npm test` (= `jest --runInBand --no-cache --forceExit --coverage`).
  - Single test: `npx jest src/<file>.test.ts` or `npx jest -t "<name>"`.
  - Without a tsconfig in place, run `npx tsc --noEmit` only after configuration exists.
- **There is no lint script** and ESLint/Prettier are not configured in the repo — do not invent
  formatting commands beyond what `.editorconfig` dictates (2 spaces, LF, final newline).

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
