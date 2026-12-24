# graphql-to-mcp

Bridge that exposes GraphQL schemas as tools and resources for
[Model Context Protocol](https://modelcontextprotocol.io/) clients. The idea is that each MCP
tool is derived deterministically from GraphQL schema types, queries, or mutations, with inputs
validated by JSON Schema.

> **Status**: early-stage project. Only the `graphql` dependency is installed; there is no
> implementation yet — `src/index.ts` contains only the license header and an `export {}`, and
> no MCP SDK has been added so far. The repository already has the toolchain (TypeScript + Jest)
> and the spec-driven development flow configured.

## Stack

- **Runtime**: Node.js, CommonJS modules (`"type": "commonjs"` in `package.json`).
  There is no `engines` field; the current dependency (`graphql@^17.1.0`) requires
  Node `^22 || ^24 || >=26`.
- **Language**: TypeScript (the compiler configuration file does not exist yet — see
  [Getting started](#getting-started)).
- **Dependencies**: `graphql` (runtime); Jest + ts-jest + TypeScript (dev).
- **Tests**: Jest with `ts-jest`.

## Getting started

```bash
npm install
```

Only two scripts are available:

| Script         | What it does                                              |
| -------------- | --------------------------------------------------------- |
| `npm run build`  | Runs `tsc` (emits to `dist/`, per `package.json`)          |
| `npm test`       | `jest --runInBand --no-cache --forceExit --coverage`      |

### ⚠️ Before running build or tests

The repository has **no `tsconfig.json`** at this stage. In practice, that means:

- `npm run build` does not compile anything — `tsc` only prints help / the version;
- `npm test` fails to compile the test files with errors like
  `TS2593: Cannot find name 'describe'`, even though `@types/jest` is installed.

Therefore, when you start implementing, create a `tsconfig.json` (with `"outDir": "dist"`,
`"rootDir": "src"` and `"types": ["jest", "node"]`) before trying to compile or test.

## Tests

The Jest configuration lives inside `package.json` (there is no `jest.config.*` file). Two
details that save time:

- **Where to put tests**: the discovery regex is `(test|src|__test__)/.*\.(spec|test)\.(js|ts)$`.
  A top-level `tests/` directory is **not** picked up; use `src/`, `test/`, or `__test__/`.
- **Minimum 95% coverage** on statements, branches, functions, and lines (`coverageThreshold.global`).
  Partial coverage fails the whole suite.

Other setup characteristics:

- `resetMocks: true` and `clearMocks: true` are global — reconfigure mocks inside each test;
- `testTimeout: 30000`;
- the `jest-junit` reporter generates `junit.xml` (already gitignored), as does `coverage/`.

## Spec-driven development (Spec Kit)

The project uses [Spec Kit](https://github.com/github/spec-kit) with OpenCode integration and a
Portuguese template preset. The full flow (`specify → plan → tasks → implement`) has manual
review gates between stages:

| Stage               | Command             | Main output                                          |
| ------------------- | ------------------- | ---------------------------------------------------- |
| Specify             | `/speckit.specify`  | `specs/NNN-<slug>/spec.md`                            |
| Clarify             | `/speckit.clarify`  | updates the specification                             |
| Plan                | `/speckit.plan`     | `plan.md`, `research.md`, `data-model.md`, `quickstart.md` |
| Manage tasks        | `/speckit.tasks`    | `specs/NNN-<slug>/tasks.md`                            |
| Analyze consistency | `/speckit.analyze`  | non-destructive report across artifacts               |
| Implement           | `/speckit.implement`| code, following `tasks.md`                             |

The command definitions live in `.opencode/commands/` and the support scripts in
`.specify/scripts/bash/`. The active templates are the pt-BR version of the local preset
(`.specify/presets/speckit-ptbr/templates/`), which overrides the English defaults;
`.specify/templates/` holds the original Spec Kit templates. Feature numbering is
**sequential** — every new feature becomes `specs/NNN-<slug>/`.

## Project principles

The normative source is the constitution at [`.specify/memory/constitution.md`](.specify/memory/constitution.md),
which takes precedence over other conventions in case of conflict. Summary of the four principles:

1. **GraphQL schema as single source of truth** — every MCP tool, resource, and type must be
   derived from and traceable to the schema, with a documented and deterministic mapping.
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
- Identifiers in code (variables, classes, functions, endpoints) and technical IDs
  such as `FR-001`, `SC-001`, `T001`, `[P]`, `[US1]` stay in English / standard format.

Note: previously, narrative artifacts (constitution, spec, plan, tasks) and code comments were
written in Brazilian Portuguese; that rule is now superseded by this document set being in
English. Technical IDs remain in their original form regardless.

Standard editor formatting (see [`.editorconfig`](.editorconfig)): 2 spaces, `LF` line endings,
no trailing whitespace, newline at end of file.

## License

The `license` field in `package.json` indicates **ISC**. The `LICENSE` file referenced in the
header of `src/index.ts` does not exist yet in the repository.

## Contributing

All new work enters through the Spec Kit flow, with TDD and the review gates described above.
See [`.specify/memory/constitution.md`](.specify/memory/constitution.md) for the constitution
amendment rules (MAJOR/MINOR/PATCH).

## Author

Bruno Carvalho de Araujo — <brunocarvalhoderaraujo@gmail.com>