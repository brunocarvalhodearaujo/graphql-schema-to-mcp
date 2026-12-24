---
description: "Lista de tarefas para implementação do recurso 001-schema-to-mcp"
---

# Tarefas: Bridge GraphQL → MCP (`schemaToMcp`)

**Entrada**: Documentos de design de `specs/001-schema-to-mcp/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Pré-requisitos**: plan.md ✅, spec.md ✅, research.md ✅ (D1–D10), data-model.md ✅, contracts/ ✅ (public-api, schema-mapping, error-contract), quickstart.md ✅ (V1–V7)

**Testes**: OBRIGATÓRIOS nesta feature — a constituição exige TDD não-negociável (Princípio III: ciclo vermelho-verde-refatorar + testes de contrato para toda ferramenta derivada do schema). Escrever cada teste antes da implementação correspondente e verificar que ele falha.

**Organização**: tarefas agrupadas por história de usuário (US1 P1, US2 P2, US3 P3) para entrega incremental e testável de forma independente.

## Convenções de caminho (do plan.md — vale sobre o template padrão)

- Testes co-localizados em `src/**/__tests__/*.test.ts` — o `testRegex` do Jest deste repo **não descobre** um diretório `tests/` de topo (verificado em `package.json`).
- Threshold global de cobertura 95% já configurado: cada implementação nova deve vir com testes que cubram seus branches desde o início.
- Runtime CommonJS (`"type": "commonjs"`), TypeScript strict; comentários de código em pt-BR, identificadores em inglês (constituição).

## Formato: `[ID] [P?] [História] Descrição`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de tarefas incompletas)
- **[História]**: US1/US2/US3 = histórias de usuário do spec.md
- Caminhos exatos de arquivos nas descrições

---

## Phase 1: Setup (Infraestrutura Compartilhada)

**Purpose**: tornar o toolchain executável — pré-condição bloqueante verificada como ausente (research D8).

- [X] T001 [P] Criar `tsconfig.json` na raiz do repositório: `module: commonjs`, `strict: true`, `esModuleInterop: true`, `target` alinhado ao Node mínimo do SDK MCP v1.x, `types: ["jest", "node"]`, `outDir: ./dist`, `include: ["src/**/*"]`, conforme research D8 e plan.md (Contexto Técnico)
- [X] T002 [P] Atualizar `package.json`: promover `"zod": "^4.6.7"` para `dependencies` (papel no fluxo principal — research D3), confirmar `express` em `devDependencies` (research D10) e adicionar script `"example": "ts-node examples/express-server.ts || node -e \"require('./examples/express-server.js')\""`; executar `npm install`
- [X] T003 Validar toolchain verde: `npx tsc --noEmit` sai 0 e `npx jest --listTests` não emite mais `TS2593: Cannot find name 'describe'` (falha observada sem tsconfig — research D8); corrigir config até ambos passarem

**Checkpoint**: build, typecheck e harness de testes compilam. Qualquer história pode começar.

---

## Phase 2: Foundational (Pré-requisitos Bloqueantes)

**Purpose**: blocos compartilhados por todas as histórias — erros estruturados e mapeamento determinístico (fonte de verdade: `contracts/schema-mapping.md`).

⚠️ **CRITICAL**: nenhuma história de usuário começa antes deste checkpoint.

### Testes first (vermelho)

- [X] T004 [P] Escrever testes com falha do envelope de erro estruturado em `src/__tests__/errors.test.ts`, cobrindo: formato `[graphql-schema-to-mcp] <CODE>: <mensagem> | field=<campo>` e as regras de segurança (proibido stack/paths/secrets no output). Citar `data-model.md` `StructuredError.code` (enum fechado INVALID_INPUT/SCHEMA_ERROR/EXECUTION_ERROR/REGISTRATION_CONFLICT), `.message`, `.details` e `contracts/error-contract.md`
- [X] T005 [P] Escrever testes com falha das regras de nome em `src/mapping/__tests__/naming.test.ts`: kebab-case, ordenação alfabética determinística (nunca `Object.keys`), sufixo ordinal `-2`/`-3` em colisão. Citar `data-model.md` `TypeDescriptor.graphQLName` e `OperationEntry.toolName`
- [X] T006 [P] Escrever testes com falha do mapeamento GraphQL→zod em `src/mapping/__tests__/type-to-zod.test.ts`: escalares (§3), enums, listas aninhadas, elementos nullable, `.nullable()`, argumentos obrigatórios vs `.optional()`, defaults via `.default(...)`, union/interface em argumento → `z.unknown()` + description dos concretos. Citar `data-model.md` `ArgumentBinding.zodField`, `.isRequired`, `.defaultValue`, `.graphQLName`, `.description` e `TypeDescriptor.kind`/`.description`

### Implementação (verde, refatorar depois)

- [X] T007 Implementar `src/errors.ts` com factory/formatador do envelope único — campos conforme `data-model.md` `StructuredError.code`, `.message`, `.details` — e código a fazer T004 passar; nenhum stack trace/path/valor de env sensível pode escapar (contrato error-contract.md §Regras de segurança)
- [X] T008 Implementar `src/mapping/naming.ts` (normalização kebab-case + sufixo ordinal determinístico em colisão + ordenação alfabética do typeMap) a fazer T005 passar (regra: `contracts/schema-mapping.md` §2)
- [X] T009 Implementar `src/mapping/type-to-zod.ts` — conversão recursa de `GraphQLInputValue.type`/tipos para zod v4 shapes que materializam `data-model.md` `ArgumentBinding.zodField`, `.isRequired`, `.defaultValue` e `.graphQLName` conforme `contracts/schema-mapping.md` §3–§4, a fazer T006 passar

**Checkpoint**: fundação pronta (erros + naming + type→zod testados) — histórias podem começar; US1 em seguida.

---

## Phase 3: User Story 1 - Expor schema GraphQL como servidor MCP sem trabalho manual (Priority: P1) 🎯 MVP

**Goal**: uma única chamada `schemaToMcp({ schema, mcpServer })` registra todos os campos de Query/Mutation como tools MCP descobertos pelo cliente, com descrições e defaults preservados.

**Independent Test**: quickstart V1 + V2 — schema mínimo com descriptions na SDL; `tools/list` do servidor contém as tools esperadas com metadados preservados (spec US1, FR-001/FR-002/FR-003).

### Tests for User Story 1 (TDD — primeiro falhar) ⚠️

- [X] T010 [US1] Escrever teste com falha do registro automático em `src/__tests__/schema-to-mcp.test.ts` (cenários quickstart V1/V2): uma tool por campo não-interno de Query e Mutation; descriptions da SDL preservadas; argumento opcional com default (`isCompleted: Boolean = false`) chega como zod `.default(false)` inspecionável. Citar `data-model.md` `MappingRegistry.entries`, `.byGraphQLOpName`, `OperationEntry.description` e `SchemaSource` (entrada não mutada)

### Implementation for User Story 1

- [X] T011 [US1] Implementar `src/registration/tools.ts`: para cada campo não-interno de Query/Mutation, registrar via `registerTool(name, { title?, description? }, callback)` do SDK v1.32.3 (métodos legados `tool()` estão deprecados — research D2) com shape zod de `type-to-zod`, execução local `graphql(schema, doc, rootValue)` com aliases de seleção estáveis derivados dos nomes zod e resultado `content[]` como `JSON.stringify(data ?? errors)`; documentar no código a origem `{ graphQLTypeName, fieldName }` de cada registro (rastreabilidade Princípio I). Citar `data-model.md` `OperationEntry.operationKind`, `.toolName`, `.argsShape` e `ArgumentBinding.graphQLName`/`.description`
- [X] T012 [US1] Implementar orquestrador `src/schema-to-mcp.ts`: validar entradas (`options`, instância de schema/servidor → erro `SCHEMA_ERROR`), percorrer typeMap em ordem alfabética determinística, delegar campos de operação a `tools.ts` e construir o `MappingRegistry`. Citar `data-model.md` `SchemaSource`, `TypeDescriptor.kind`/`.description`/`.graphQLName`, `MappingRegistry.entries`/`.byGraphQLOpName` e pré-condições de `contracts/public-api.md`; não mutar o schema recebido (data-model Regra 2)
- [X] T013 [P] [US1] Conectar superfície pública em `src/index.ts`: exportar `schemaToMcp` e tipos `SchemaToMcpOptions`/registro exatamente conforme assinatura de `contracts/public-api.md` (retorno void, campos obrigatórios apenas)
- [X] T014 [US1] Executar suíte US1 verde (`npx jest src/__tests__/schema-to-mcp.test.ts`) e validar manualmente quickstart V1/V2; refatorar mantendo os testes verdes (ciclo vermelho-verde-refatorar — Princípio III)

**Checkpoint**: MVP funcional — schema GraphQL vira servidor MCP com zero declaração manual.

---

## Phase 4: User Story 2 - Consumir tipos complexos via URIs parametrizadas (Priority: P2)

**Goal**: catálogo navegável de tipos + resources com templates `graphql://` para elementos identificáveis, incluindo enums/unions/interfaces como descritores.

**Independent Test**: quickstart V4 — `type Todo { id: ID! }` + `Query.todo(id: ID!)` geram template `graphql://todos/{id}` e resource estático `graphql://types/todo`; leitura devolve o JSON do Todo (spec US2, FR-005/FR-006).

### Tests for User Story 2 (TDD — primeiro falhar) ⚠️

- [X] T015 [P] [US2] Escrever testes com falha de resources em `src/__tests__/resources.test.ts`: resource estático por tipo objeto; template criado só quando heurística determinística do §6 do contrato de mapeamento se cumpre (`id: ID!` + query por id); `{ list: undefined }` sem enumerável; enums/unions/interfaces entram no catálogo com valores concretos/implementações; colisão de nomes resolve com sufixo ordinal. Citar `data-model.md` `OperationEntry.resourceTemplateUri`, `TypeDescriptor.implementsInterfaces`/`.kind`/`.description` e regra 4 do data-model (colisão nunca silenciosa)

### Implementation for User Story 2

- [X] T016 [P] [US2] Implementar `src/mapping/descriptors.ts`: geração do JSON de estrutura por tipo (overview), entradas catalográficas para enums (valores + descriptions na medida possível — nota de contrato §4) e unions/interfaces via `getPossibleTypes`/`getImplementations` (`contracts/schema-mapping.md` §7)
- [X] T017 [US2] Implementar `src/registration/resources.ts`: `registerResource` para URI estática `graphql://types/<tipo>` e `ResourceTemplate('graphql://<collection>/{id}', { list })` com callback de leitura que executa a query por id localmente, resource não encontrado → envelope `EXECUTION_ERROR` seguro; integrar em `src/schema-to-mcp.ts` mantendo determinismo alfabético e o MappingRegistry atualizado (`data-model.md` `OperationEntry.resourceTemplateUri`; heurística §6 do contrato)
- [X] T018 [US2] Executar suíte completa verde e validar quickstart V4 + edge cases de colisão (spec Casos de Borda); refatorar mantendo verde

**Checkpoint**: US1 e US2 funcionam independently; catálogo de tipos navegável via MCP.

---

## Phase 5: User Story 3 - Erros claros sem vazamento de internals (Priority: P3)

**Goal**: validação antes da execução e erros estruturados `[graphql-schema-to-mcp] <CODE>: …` sem stack trace/segredos ao cliente.

**Independent Test**: quickstart V3 + V6 — argumento obrigatório ausente falha com `INVALID_INPUT` antes de qualquer GraphQL; resolver lançando string sensível retorna `EXECUTION_ERROR` que **não** contiene o valor da string (spec US3, FR-008).

### Tests for User Story 3 (TDD — primeiro falhar) ⚠️

- [X] T019 [P] [US3] Escrever testes com falha de propagação de erros em `src/__tests__/error-propagation.test.ts`: tool derivada de `todo(id: ID!)` sem `id` → `INVALID_INPUT` com `field=id` e mensagem segura, sem execução GraphQL (assert via spy); resolver que lança string marcada como sensível → envelope `EXECUTION_ERROR` sem a sensível no output; chamada válida executa normalmente. Citar `data-model.md` `StructuredError.code`/`.message`/`.details` e as 4 regras de segurança do `contracts/error-contract.md`

### Implementation for User Story 3

- [X] T020 [US3] Conectar o envelope estruturado nos callbacks de tool (`src/registration/tools.ts`) e de resource read (`src/registration/resources.ts`): validação zod já aplicada pelo SDK vira `INVALID_INPUT`; `GraphQLError.message` é seguro (sanitizado pelo GraphQL), stack nunca; fallbacks catastróficos fora do controle da biblioteca ficam documentados no código
- [X] T021 [P] [US3] Adicionar o caminho `REGISTRATION_CONFLICT` em `src/schema-to-mcp.ts`: verificação de duplicatas nome/URI antes do registro e conversão de colisões não-resolvidas externas no envelope (rara — colisão normal já é resolvida por sufixo ordinal no naming)

**Checkpoint**: todas as histórias independentes e endurecidas; nenhuma informação interna vaza ao cliente MCP.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [ ] T022 [P] Criar `examples/express-server.ts`: Express sobre `node:http` com `StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })`, transport novo por request e `response.on('close', () => transport.close())` (setup de referência do prompt; research D6), schema demo via `buildSchema`, handler 500 JSON-RPC `-32603` como no exemplo do prompt
- [ ] T023 [P] Escrever `README.md` na raiz: uso da API (snippet de `contracts/public-api.md`), resumo das regras de mapeamento com link para `specs/001-schema-to-mcp/contracts/schema-mapping.md`, exemplo Express stateless e instruções de execução do script `example`
- [ ] T024 Validar quickstart V5 (stateless multi-request): subir o exemplo e enviar 50+ requisições MCP sequenciais via cliente SDK — todas processadas sem colisão de request IDs/estado residual (SC-004, FR-007)
- [ ] T025 Confirmar `npm test` com cobertura global ≥95% (thresholds do `package.json`) e registrar evidência do ciclo TDD na revisão (constituição: gate de merge exige testes escritos antes do código)
- [ ] T026 Auditoria de constituição em todo o diff: comentários pt-BR, identificadores/IDs técnicos em inglês, nenhum segredo commitado nem impresso em log, nomes de tools/resources estáveis e documentados (MAJOR se renomear), `examples/` não vaza para dependências de runtime

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências — T001/T002 em paralelo; T003 após ambos
- **Foundational (Phase 2)**: depende do Setup — **bloqueia todas as histórias**; T004–T006 (testes) podem rodar juntos, depois T007→T008→T009
- **User Stories (Phases 3–5)**: após Foundational; US1 primeiro (MVP), depois US2/US3 em sequência de prioridade (podem paralelizar se houver mais devs)
- **Polish (Phase 6)**: depende de US1+US2+US3 concluídas

### User Story Dependencies

- **US1 (P1)**: só precisa da Foundational — nenhuma dependência entre histórias
- **US2 (P2)**: depende da Foundational; reutiliza naming/type-to-zod e integra-se ao orquestrador de US1, mas é testável sozinha (quickstart V4)
- **US3 (P3)**: depende da Foundational + artefatos de US1/US2 que ela endurece (envelope já existe em `errors.ts`); testável via quickstart V3/V6

### Within Each User Story

- Testes primeiro e verificadamente vermelhos antes de qualquer implementação (constituição Princípio III)
- Implementação → integração ao orquestrador → validação do quickstart da história → refatorar mantendo verde

### Parallel Opportunities

- Phase 1: T001 ∥ T002 (arquivos diferentes)
- Phase 2: T004 ∥ T005 ∥ T006 (três arquivos de teste distintos, todos vermelhos e independentes)
- Phase 3: T013 [P] paralela a qualquer tarefa de implementação US1
- Phase 4: T015 ∥ T016 (teste de resources e descriptors em arquivos distintos)
- Phase 5: T019 ∥ T021
- Phase 6: T022 ∥ T023

---

## Parallel Example: User Story 1

```bash
# Testes da história primeiro (deve falhar):
Task: "Escrever teste com falha do registro automático em src/__tests__/schema-to-mcp.test.ts"
# Implementação só depois; T013 pode andar em paralelo (arquivo próprio):
Task: "Conectar superfície pública em src/index.ts conforme contracts/public-api.md"
```

## Parallel Example: Phase 2 (Foundational)

```bash
# Três suites de contrato vermelho juntas, arquivos distintos:
Task: "src/__tests__/errors.test.ts (StructuredError)"
Task: "src/mapping/__tests__/naming.test.ts (toolName/graphQLName)"
Task: "src/mapping/__tests__/type-to-zod.test.ts (ArgumentBinding.zodField)"
# Depois, sequencial para manter o ciclo vermelho→verde por módulo:
T007 → T008 → T009
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1: Setup (tsconfig + deps — desbloqueia toolchain)
2. Phase 2: Foundational (erros, naming, type→zod — bloqueante)
3. Phase 3: User Story 1 (tools de Query/Mutation + orquestrador + exports)
4. **STOP and VALIDATE**: quickstart V1/V2 verdes + cobertura US1 ≥95%
5. Demo: qualquer cliente MCP descobre as operações do schema sem declaração manual

### Incremental Delivery

1. Setup + Foundational → fundação pronta
2. + US1 → MVP (registro automático de operações)
3. + US2 → catálogo de tipos e URIs parametrizadas (`graphql://`)
4. + US3 → endurecimento: erros estruturados sem vazamento
5. Each story adds value without breaking previous ones

### Parallel Team Strategy

- Todos no Setup+Foundational juntos (Phase 2 tem 3 suites de teste paralelizáveis)
- Dev A: US1; Dev B: US2 (após Foundational, sobre naming/descriptors já prontos); Dev C: US3 quando artefatos das outras existirem — T021 é quase independente

---

## Notes

- Tasks marcadas [P] = arquivos diferentes, sem dependência de tarefa incompleta
- Citações `data-model.md` `Entidade.campo` são a fonte canônica de restrições; tasks não duplicam regras, só acrescentam estreitamentos locais quando indicado
- Verificar falha dos testes antes de implementar (ciclo TDD — gate de merge da constituição)
- Commit após cada tarefa ou grupo lógico; parar em qualquer checkpoint para validar independentemente
- Evitar: ambiguidade, conflitos no mesmo arquivo entre tarefas [P], dependências cruzadas que quebrem a independência das histórias
