# Plano de Implementação: Bridge GraphQL → MCP (`schemaToMcp`)

**Branch**: `001-schema-to-mcp` | **Data**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

## Resumo

Expor schemas GraphQL como recursos/ferramentas MCP discovers por qualquer cliente, via uma única função determinística (`schemaToMcp({ schema, mcpServer })`) que usa `registerResource`/`ResourceTemplate` e `registerTool` da API oficial do SDK MCP v1.32.3, com validação de entradas construída em zod a partir dos tipos GraphQL (espelhando as regras de mapeamento do `graphql-2-json-schema`, sem torná-lo dependência). Execução das operações acontece via resolvers locais do schema (padrão) ou um executor injetável opcional; o transporte streamable HTTP stateless fica documentado no exemplo Express.

## Contexto Técnico

**Linguagem/Versão**: TypeScript 6.x, Node.js com **CommonJS** (`"type": "commonjs"` — decisão registrada em FR-010 do spec; sintaxe ESM do prompt original é ilustrativa)

**Dependências principais**: `graphql` ^17.1.0 e `@modelcontextprotocol/sdk` ^1.32.3 (já instalados); `zod` 4.x (validação de inputs, já presente em node_modules — a ser promovido a dependência formal); `express` **apenas devDependency** (servidor de exemplo). `@graphql-tools/schema` e `graphql-2-json-schema` **não serão dependências** (YAGNI / Princípio IV; `buildSchema`/mesclagem nativa do `graphql` cobre o exemplo, e as regras de mapeamento do pacote de referência são reimplementadas e documentadas).

**Armazenamento**: N/A — biblioteca stateless, sem persistência própria.

**Testes**: Jest 30 + ts-jest (config no `package.json`), ciclo TDD vermelho-verde-refatorar conforme Princípio III da constituição; threshold global de cobertura 95% já configurado. Testes devem ficar em `src/`, `test/` ou `__test__/` (o `testRegex` do Jest **não captura** diretório `tests/`).

**Plataforma de destino**: Node.js (runtime mínimo alinhado ao SDK MCP v1.x); exemplo servidor roda em Express sobre `node:http`.

**Tipo de projeto**: biblioteca (npm) + exemplo executável.

**Metas de desempenho**: registro do schema em tempo O(n) sobre o número de tipos/operações — alvo: schemas com 200+ tipos registados em < 5 s localmente; leituras de resource sem I/O bloqueante além da execução GraphQL subjacente.

**Restrições**: erros estruturados sem stack trace/segredos vazados ao cliente (FR-008); nomes de tools/resources estáveis após publicação (MAJOR em renomear); nenhum segredo commitado nem impresso em log.

**Escala/escopo**: qualquer schema GraphQL válido; nenhuma expectativa de carga além do modo stateless multi-requisição descrito no SC-004.

**Pré-condição técnica verificada**: o repositório **não possui `tsconfig.json`** — sem ele, `npm run build` falha (exit 1) e a suíte de testes não compila (`TS2593: Cannot find name 'describe'`). Criar `tsconfig.json` (`module: commonjs`, `strict`, `types: ["jest","node"]`, `esModuleInterop`) é tarefa prévia bloqueante no plano de tarefas.

## Verificação da Constituição

*PORTÃO (GATE): deve passar antes da pesquisa da Fase 0; reavaliado após a Fase 1.*

| Princípio | Avaliação na entrada do plan |
|-----------|------------------------------|
| I. GraphQL Schema como Fonte de Verdade | ✅ Planejado: mapeamento determinístico e documentado em `contracts/schema-mapping.md`; nenhuma regra depende de convenção implícita fora do schema. |
| II. Conformidade com o Protocolo MCP | ✅ Planejado: APIs oficiais `registerResource`/`ResourceTemplate`/`registerTool` (verificadas na instalação v1.32.3); validação zod derivada dos tipos GraphQL; erros estruturados sem vazamento (FR-008). |
| III. TDD (NON-NEGOTIABLE) | ✅ Planejado: contratos de mapeamento como testes executáveis escritos antes da implementação; cobertura 95% exigida pelo harness existente. |
| IV. Simplicidade e Dependências Mínimas (YAGNI) | ✅ Sem dependência `graphql-2-json-schema` (regra reimplementada); `express` só devDep; sem abstrações além do fluxo bridge schema→MCP. |

**Estado do gate**: PASS — nenhuma violação exige justificação na Tabela de Complexidade abaixo. Reavaliação pós-Fase 1: design mantém os quatro princípios (contratos documentados, APIs oficiais, plano de testes por contrato, zero dependências novas fora do fluxo principal). Sem violations → tabela vazia.

## Estrutura do Projeto

### Documentação (este recurso)

```text
specs/001-schema-to-mcp/
├── plan.md              # Este arquivo
├── research.md          # Saída da Fase 0
├── data-model.md        # Saída da Fase 1
├── quickstart.md        # Saída da Fase 1
├── contracts/           # Saída da Fase 1
│   ├── public-api.md            # Contrato da função schemaToMcp e opções
│   ├── schema-mapping.md        # Regras determinísticas GraphQL → zod/MCP (fonte de verdade do mapeamento)
│   └── error-contract.md        # Formato dos erros estruturados propagados ao cliente MCP
└── tasks.md             # Saída da Fase 2 (comando /speckit.tasks — NÃO criado por este comando)
```

### Código-Fonte (raiz do repositório)

Opção única aplicável: biblioteca + exemplo. Testes co-localizados em `src/` (o Jest deste repo **não descobre** diretório `tests/` de topo).

```text
src/
├── index.ts                  # Ponto de entrada público: exporta schemaToMcp e tipos
├── schema-to-mcp.ts          # Orquestrador: percorre o schema, delega registro
├── mapping/
│   ├── type-to-zod.ts        # GraphQLType → zod schema (escalars, enums, listas, nulabilidade, defaults)
│   ├── naming.ts             # Regra determinística de nomes de tools/resources + colisão
│   └── descriptors.ts        # Geração de metadados/descrições e JSON de introspecção por tipo
├── registration/
│   ├── resources.ts          # registerResource (estáticos: tipos/overview) + ResourceTemplate (tipos com id)
│   └── tools.ts              # registerTool por campo de Query/Mutation + executor
├── errors.ts                 # Erro estruturado MCP-friendly (sem stack/segredos)
└── __tests__/                # Testes co-localizados (*.test.ts) — capturados pelo testRegex do Jest
examples/
└── express-server.ts         # Servidor Express stateless completo (setup de referência do prompt)
tsconfig.json                 # NOVO — pré-condição bloqueante (module: commonjs, strict, types jest/node)
```

**Decisão de estrutura**: layout único `src/` com subdiretórios por responsabilidade (mapping / registration / errors), mantendo o entrypoint plano e testável sem mocking pesado. Exemplo isolado em `examples/` para não inflar a superfície da biblioteca nem adicionar `express` às dependências de runtime.

## Rastreamento de Complexidade

> Preencher somente se houver violações da constituição — **nenhuma** nesta fase.

| Violação | Por que é necessário | Por que alternativa mais simples foi rejeitada |
|-----------|------------|-------------------------------------|
| —        | —          | —                                    |
