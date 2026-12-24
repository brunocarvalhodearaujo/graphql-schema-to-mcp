# AGENTS.md — graphql-to-mcp

Bridge GraphQL → MCP. Node.js CommonJS (`"type": "commonjs"`), TypeScript, Jest.
Repositório em estágio inicial: a única dependência de runtime é `graphql` (sem SDK de MCP);
`src/index.ts` contém apenas o header de licença e um `export {}`.

## Estado atual do toolchain (leia antes de confiar nos scripts)

O repositório ainda não tem `tsconfig.json`. Consequências verificadas:

- `npm run build` (`tsc`) imprime a ajuda/imprime versão e **falha com exit 1** — não compila nada.
- `npm test` **falha na compilação** dos testes: sem tsconfig, o ts-jest emite
  `TS2593: Cannot find name 'describe' / 'expect'`, mesmo com `@types/jest` instalado.
- Antes de escrever ou validar código, crie um `tsconfig.json` com `"types": ["jest", "node"]`
  (e `esModuleInterop`/`strict`); com isso o ts-jest compila e os testes passam.

Não assuma que build, typecheck ou suíte estão verdes: hoje nenhum dos três roda.

## Comandos

- Testes: `npm test` (= `jest --runInBand --no-cache --forceExit --coverage`).
  - Teste único: `npx jest src/<arquivo>.test.ts` ou `npx jest -t "<nome>"`.
  - Sem tsconfig criado, rode `npx tsc --noEmit` apenas depois de existir configuração.
- **Não existe script de lint** e não há ESLint/Prettier configurados no repo — não invente
  comandos de formatação além do que o `.editorconfig` dita (2 espaços, LF, newline final).

## Pegadinhas do Jest (config vive dentro de `package.json`, sem arquivo jest.config.*)

- **Descoberta de testes**: `testRegex: (test|src|__test__)/.*\.(spec|test)\.(js|ts)$`.
  Um diretório de topo chamado `tests/` **não é capturado** — os testes devem ficar em
  `src/`, `test/` ou `__test__/`. Colocar em `tests/` faz o Jest rodar zero testes e sair com
  código 1 ("No tests found"), sem mensagem de erro sobre a pasta.
- **Threshold de cobertura**: `coverageThreshold.global` exige **95%** em statements,
  branches, functions e lines. Cobertura parcial falha a suíte inteira — escreva testes que
  cubram os módulos novos desde o início (o que já é exigido pela constituição).
- `resetMocks: true` + `clearMocks: true` são globais: mocks não persistem entre testes,
  reconfigure dentro de cada `test`.
- Reporters incluem `jest-junit` (gera `junit.xml`) e cobertura em lcov/cobertura — artefatos
  já estão no `.gitignore`; não commite.

## Spec Kit (desenvolvimento orientado por spec)

O projeto foi inicializado com Spec Kit (`speckit_version` 1.4.5, integração `opencode`,
preset pt-BR `speckit-ptbr` ativo). Isso muda o fluxo de trabalho padrão:

- A constituição em `.specify/memory/constitution.md` **prevalece sobre qualquer outra
  prática em caso de conflito** — leia-a antes de implementar algo não trivial.
- Recursos novos entram via comandos `/speckit.*` (ex.: `speckit.specify`, `speckit.plan`,
  `speckit.tasks`, `speckit.implement`). As definições estão em `.opencode/commands/`; os
  scripts de apoio ficam em `.specify/scripts/bash/` (sh, não bash-only).
- A numeração de features é **sequencial**: cada recurso vira `specs/NNN-<slug>/`. Não crie
  diretórios de feature à mão com outro esquema.
- `.specify/.gitignore` já exclui estado local da máquina (ex.: `feature.json`) — não force o
  commit desses arquivos.

## Restrições de domínio (da constituição, verifique antes de codar)

- **TDD é obrigatório e non-negotiable**: teste primeiro (vermelho), implementação mínima,
  depois refatorar mantendo verde. Vale para feature nova, correção e alteração de lógica existente.
- Toda tool/resource MCP deve ser derivado e rastreável ao schema GraphQL (tipos/queries/mutations);
  mapeamento schema→MCP deve ser documentado e determinístico.
- Entradas de cada tool devem ser validadas por JSON Schema derivado dos tipos GraphQL; erros
  estruturados, sem vazar stack trace ou credenciais ao cliente.
- Segredos (tokens GraphQL, API keys) só via variáveis de ambiente/config local fora do git —
  nunca commitados nem impressos em log.
- Nomes de tools/resources publicados são estáveis: renomear é mudança incompatível (MAJOR).
- YAGNI: nenhuma dependência externa sem papel claro no fluxo principal e escopo mínimo.

## Idioma

- Artefatos narrativos (constitution, spec, plan, tasks, este arquivo) em **português brasileiro**.
- Comentários no código-fonte em **pt-BR**.
- Identificadores (variáveis, classes, funções, endpoints) e IDs técnicos (`FR-001`, `T001`,
  `MUST`) permanecem em **inglês** / formato padrão.
