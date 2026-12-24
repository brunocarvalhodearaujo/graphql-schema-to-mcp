# graphql-to-mcp

Bridge que expõe schemas GraphQL como ferramentas (tools) e recursos (resources) para
clientes do [Model Context Protocol](https://modelcontextprotocol.io/). A ideia é que cada
tool MCP seja derivada de forma determinística de tipos, queries ou mutations do schema
GraphQL, com entrada validada por JSON Schema.

> **Status**: projeto em estágio inicial. Há apenas a dependência `graphql` instalada; não há
> implementação ainda — `src/index.ts` contém somente o header de licença e um `export {}`, e
> nenhum SDK de MCP foi adicionado até agora. O repositório já tem o toolchain (TypeScript +
> Jest) e o fluxo de desenvolvimento orientado por spec configurados.

## Stack

- **Runtime**: Node.js, módulo CommonJS (`"type": "commonjs"` em `package.json`).
  Não há campo `engines`; a dependência atual (`graphql@^17.1.0`) exige Node `^22 || ^24 || >=26`.
- **Linguagem**: TypeScript (o arquivo de configuração do compilador ainda não existe — ver
  [Primeiros passos](#primeiros-passos)).
- **Dependências**: `graphql` (runtime); Jest + ts-jest + TypeScript (dev).
- **Testes**: Jest com `ts-jest`.

## Primeiros passos

```bash
npm install
```

Os scripts disponíveis são apenas dois:

| Script    | O que faz                                              |
| --------- | ------------------------------------------------------ |
| `npm run build`  | Executa `tsc` (emite em `dist/`, conforme `package.json`) |
| `npm test`       | `jest --runInBand --no-cache --forceExit --coverage`     |

### ⚠️ Antes de rodar build ou testes

O repositório **não possui um `tsconfig.json`** nesta fase. Na prática isso significa:

- `npm run build` não compila nada — o `tsc` apenas imprime a ajuda/imprime a versão;
- `npm test` falha na compilação dos arquivos de teste com erros como
  `TS2593: Cannot find name 'describe'`, mesmo com `@types/jest` instalado.

Portanto, ao começar a implementar, crie um `tsconfig.json` (com `"outDir": "dist"`,
`"rootDir": "src"` e `"types": ["jest", "node"]`) antes de tentar compilar ou testar.

## Testes

A configuração do Jest vive dentro de `package.json` (não há arquivo `jest.config.*`). Dois
detalhes que economizam tempo:

- **Onde colocar os testes**: a regex de descoberta é `(test|src|__test__)/.*\.(spec|test)\.(js|ts)$`.
  Um diretório `tests/` na raiz **não** é capturado; use `src/`, `test/` ou `__test__/`.
- **Cobertura mínima de 95%** em statements, branches, functions e lines (`coverageThreshold.global`).
  Cobertura parcial reprova a suíte.

Outras características do setup:

- `resetMocks: true` e `clearMocks: true` são globais — reconfigure mocks dentro de cada teste;
- `testTimeout: 30000`;
- o reporter `jest-junit` gera `junit.xml` (já ignorado pelo git), assim como `coverage/`.

## Desenvolvimento orientado por spec (Spec Kit)

O projeto usa [Spec Kit](https://github.com/github/spec-kit) com integração para OpenCode e um
preset de templates em português. O fluxo completo (`specify → plan → tasks → implement`) tem
gates de revisão manual entre as etapas:

| Etapa       | Comando              | Saída principal                          |
| ---------- | -------------------- | ---------------------------------------- |
| Especificar | `/speckit.specify`   | `specs/NNN-<slug>/spec.md`                |
| Clarificar  | `/speckit.clarify`   | atualiza a especificação                  |
| Planejar    | `/speckit.plan`      | `plan.md`, `research.md`, `data-model.md`, `quickstart.md` |
| Gerenciar tarefas | `/speckit.tasks` | `specs/NNN-<slug>/tasks.md`              |
| Analisar consistência | `/speckit.analyze` | relatório não destrutivo entre artefatos |
| Implementar | `/speckit.implement` | código, seguindo o `tasks.md`            |

As definições dos comandos ficam em `.opencode/commands/` e os scripts de apoio em
`.specify/scripts/bash/`. Os templates ativos são a versão pt-BR do preset local
(`.specify/presets/speckit-ptbr/templates/`), que substitui os padrões em inglês;
`.specify/templates/` guarda os templates originais do Spec Kit. A numeração de features é
**sequencial** — cada novo recurso vira `specs/NNN-<slug>/`.

## Princípios do projeto

A fonte normativa é a constituição em [`.specify/memory/constitution.md`](.specify/memory/constitution.md),
que prevalece sobre outras convenções em caso de conflito. Resumo dos quatro princípios:

1. **Schema GraphQL como fonte de verdade** — toda tool, resource e tipo MCP deve ser derivado
   e rastreável ao schema, com mapeamento documentado e determinístico.
2. **Conformidade com o protocolo MCP** — entradas validadas por JSON Schema derivado dos tipos
   GraphQL; erros estruturados, sem vazar stack traces ou credenciais ao cliente.
3. **TDD obrigatório (non-negotiable)** — ciclo vermelho → verde → refatorar em toda implementação,
   incluindo testes de contrato para as tools derivadas do schema.
4. **Simplicidade e dependências mínimas (YAGNI)** — nenhuma capacidade além do propósito central
   do bridge sem justificativa documentada; toda dependência externa deve ter papel claro no fluxo principal.

Restrições adicionais relevantes: segredos (tokens GraphQL, API keys) só por variáveis de
ambiente ou config local fora do versionamento, e nomes de tools/resources publicados são
estáveis — renomeá-los é tratado como mudança incompatível (MAJOR).

## Idioma

- **Português (pt-BR)**: artefatos narrativos (constitution, spec, plan, tasks) e comentários no código-fonte.
- **Inglês**: identificadores de código (variáveis, classes, funções, endpoints) e IDs técnicos
  como `FR-001`, `SC-001`, `T001`, `[P]`, `[US1]`.

Formatação padrão do editor (ver [`.editorconfig`](.editorconfig)): 2 espaços, fim de linha
`LF`, sem espaço em branco à direita e newline no final do arquivo.

## Licença

O campo `license` em `package.json` indica **ISC**. O arquivo `LICENSE` referenciado no header
de `src/index.ts` ainda não existe no repositório.

## Contribuindo

Todo trabalho novo entra pelo fluxo do Spec Kit, com TDD e gates de revisão descritos acima.
Consulte [`.specify/memory/constitution.md`](.specify/memory/constitution.md) para as regras de
emenda da constituição (MAJOR/MINOR/PATCH).

## Autor

Bruno Carvalho de Araujo — <brunocarvalhoderaraujo@gmail.com>
