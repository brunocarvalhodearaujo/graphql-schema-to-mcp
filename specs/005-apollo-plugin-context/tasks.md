---

description: "Lista de tarefas de implementação do recurso 005-apollo-plugin-context"
---

# Tarefas: Contexto de requisição no apolloMcpPlugin

**Entrada**: Documentos de design de `/specs/005-apollo-plugin-context/` (plan.md, spec.md, research.md, data-model.md, contracts/plugin-context.md, quickstart.md)

**Pré-requisitos**: plan.md ✅, spec.md ✅ (3 histórias: US1 P1, US2 P2, US3 P3), research.md ✅ (D1–D7), data-model.md ✅, contracts/ ✅, quickstart.md ✅

**Testes**: OBRIGATÓRIOS — a constituição (Princípio III) exige TDD não-negociável; cada par teste→implementação segue vermelho → verde → refatorar mantendo a suíte inteira verde e a cobertura global ≥95% (threshold do jest). Testes sempre em `src/**\/*.spec.ts` (gotcha de descoberta do Jest — nunca `tests/`).

**Organização**: Tarefas agrupadas por história de usuário para implementação/testes independentes.

## Formato: `[ID] [P?] [História] Descrição`

- **[P]**: Pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa incompleta)
- **[História]**: Vínculo com a história do spec.md (US1, US2, US3)
- Caminhos exatos nas descrições; citações canônicas `data-model.md § N (Entidade.campo)` e `contracts/plugin-context.md G-Cx` em vez de prosa duplicada

## Convenções de Caminho

- Projeto único: código em `src/`, exemplos em `examples/`. Testes colocalizados em `src/**/*.spec.ts`.
- Restrição estrutural transversal a TODAS as tarefas (herdada da feature 004): nada em `src/` importa `@apollo/server`; `http.IncomingMessage`/`ServerResponse` vêm de `node:http` (já importado no listener) — research D3.
- Nenhum novo code em `ERROR_CODES`: reutilizar `SCHEMA_ERROR` (validação) e `EXECUTION_ERROR` (falha de factory) via os helpers existentes de `src/errors.ts`.
- Superfície aditiva apenas: nenhum nome público existente é renomeado/removido (research D7; versão do pacote 1.0.2 → 1.1.0 na fase final).

---

## Fase 1: Configuração (Infraestrutura Compartilhada)

**Propósito**: Baseline verde antes de qualquer mudança — nenhuma dependência nova é necessária nesta feature (plan.md, Contexto Técnico).

- [X] T001 Capturar o baseline sem alterar arquivos: rodar `npm test` e `npx tsc --noEmit`; ambos devem passar com cobertura global ≥95% como estado de referência das fases seguintes *(verde em 2026-12-24: 147 testes, statements 99.39%, branches 97.2%, functions/lines 100%; `npx tsc --noEmit` OK)*

---

## Fase 2: Fundacional (Pré-requisitos Bloqueantes)

**Propósito**: Superfície compartilhada de tipos + plumbing neutro `contextValue` (research D1/D3) — DEVE estar completa antes de qualquer história: US1 e US2 dependem deste threading.

- [X] T002 Adicionar a superfície de tipos aditiva em `src/apollo/options.ts` e re-exportar do barrel em `src/index.ts`: tipo exportado `ApolloMcpContextFactory` — assinatura canônica `(request: http.IncomingMessage) => unknown | Promise<unknown>`, argumento único conforme data-model.md § 1 (`ApolloMcpContextFactory`) e research D3 (Q2=A; `res` não é repassado); campo opcional `context?: ApolloMcpContextFactory` em `ApolloMcpPluginOptions` (data-model.md § 2) e `context?: ApolloMcpContextFactory | undefined` em `ResolvedApolloMcpOptions` (data-model.md § 3). SOMENTE tipos/assinaturas — nenhuma validação runtime de `typeof context === 'function'` nesta tarefa (fica na US3/T010); comportamento existente inalterado (G-C3), suíte completa verde
- [X] T003 Escrever os testes QUE FALHAM para o plumbing `contextValue` em `src/schema-to-mcp.spec.ts` (harness existente com `Client` + `InMemoryTransport.createLinkedPair()`): schema cuja Query/Mutation tem field resolver que ecoa um marcador vindo de `context`, registrado via `schemaToMcp({ schema, mcpServer, contextValue: { marcador } })`; asserções: (a) tool call devolve o marcador; (b) leitura template e enumeração de resource também observam o mesmo valor; (c) omitir `contextValue` ⇒ comportamento byte a byte igual ao atual (G-C3). Deve falhar antes da implementação (campo inexistente / não propagado) *(vermelho confirmado: 2 falhas com `ctx=ausente`, T003(c) verde como esperado)*
- [X] T004 Implementar o threading D1 em `src/schema-to-mcp.ts`, `src/registration/tools.ts` e `src/registration/resources.ts`: campo opcional `contextValue?: unknown` em `SchemaToMcpOptions` (data-model.md § 4), repassado aos options internos dos dois registradores; injetar `contextValue` em TODOS os pontos de execução `graphql({ schema, source, variableValues })` existentes — callback da tool em `tools.ts`, leitura template e o callback de collection list em `resources.ts`. Omitir o campo ⇒ `undefined` no executor = comportamento atual (data-model.md § 4 invariantes). Fazer T003 verde; refatorar mantendo a suíte inteira verde com cobertura ≥95%. Depende de T002/T003 *(verde: 150 testes, statements 99.39%, branches 97.2%; `tsc` das duas árvores OK)*

**Checkpoint**: Fundação pronta — types + plumbing neutros verdes; histórias podem começar em paralelo onde indicado.

---

## Fase 3: História de Usuário 1 — Injetar dados da requisição nas ferramentas derivadas do schema (Prioridade: P1) 🎯 MVP

**Objetivo**: Com `context` declarado na fábrica, a função é computada uma vez por requisição HTTP em `/mcp` e o valor chega como contexto GraphQL aos resolvers das tools — paridade com o `expressMiddleware` (FR-002, SC-001).

**Teste independente**: Iniciar listener real via `apolloMcpPlugin({ port, context })` com schema cujos resolvers ecoam um valor derivado dos cabeçalhos; cliente MCP streamable chama a tool e o resultado reflete o header — sem nenhum outro componente da biblioteca além do adaptador.

### Testes da História 1 ⚠️ (escrever PRIMEIRO e garantir que FALHEM)

- [X] T005 Escrever os testes QUE FALHAM em um novo arquivo `src/apollo/context.spec.ts`, replicando o harness de `src/apollo/plugin.spec.ts` (`pickPort()`, `connectMcpClient()` com `StreamableHTTPClientTransport`, fake service `{ schema }`): (a) plugin registrado com `context: (req) => ({ token: req.headers['x-token'] })` e tool cujo resolver ecoa `context.token` — chamada MCP devolve o valor do header enviado; (b) spy na factory conta exatamente **uma** invocação por requisição, mesmo com múltiplos artefatos no schema (G-C1/Q1=A); (c) factory assíncrona (`async`) funciona igual (research D6); (d) sem a opção `context`, o tool call permanece idêntico ao estado pré-feature e a factory nunca é chamada (FR-001/SC-002). Deve falhar: os campos de tipo existem desde T002, mas o listener ainda ignora `options.context` *(vermelho confirmado: 3 falhas por contexto não propagado; controle T005(d) verde como pin da G-C3)*

### Implementação da História 1

- [X] T006 Computar e injetar o contexto por requisição em `src/apollo/listener.ts` (`handleRequest`): após a validação do JSON do corpo e ANTES da criação do transporte/`McpServer` da troca, computar `const contextValue = options.context ? await options.context(req) : undefined` (data-model.md § "Fluxo de dados"; research D2 — uma computação por requisição, awaited para cobrir valor síncrono e Promise); passar `contextValue` na chamada existente `schemaToMcp({ schema, mcpServer })`; envolver falha da factory em erro canônico `EXECUTION_ERROR` com mensagem **fixa e determinística** (ex.: "falha ao computar o contexto da requisição MCP"), sem log nem exposição do conteúdo (data-model.md § "Regras de validação", linha 2; contracts/plugin-context.md G-C5 e matriz de erros). `src/apollo/plugin.ts` não muda assinaturas — o resolved com `context` flui via `createMcpListener(resolved, …)` já existente. Fazer T005 verde; suíte completa verde com cobertura ≥95%. Depende de T004 *(verde: 154 testes, statements 99.2%, branches 97.2%; `tsc` OK — US1 MVP completo e testável isoladamente)*

**Checkpoint**: Nesta altura a US1 deve estar totalmente funcional e testável isoladamente — tools derivadas do schema veem o contexto da requisição (MVP validável via quickstart V1).

---

## Fase 4: História de Usuário 2 — Mesmo contexto também nas leituras de resources (Prioridade: P2)

**Objetivo**: Paridade completa — leitura template e enumeração de resources observam o MESMO valor computado por requisição, com isolamento estrutural entre requisições concorrentes (FR-003, SC-005; spec US2 cenários 1–2).

**Teste independente**: Schema com tipo heurístico (`id: ID!` + Query de id único + Query de coleção) servido por listener real do plugin com `context`; cliente MCP lista/lê resources e duas requisições paralelas com headers distintos nunca cruzam valores — sem inspeção além do contrato MCP.

### Testes da História 2 ⚠️ (escrever PRIMEIRO; vermelhidade é evidência de gap)

- [X] T007 Estender os testes em `src/apollo/context.spec.ts` (mesmo harness da US1): (a) resource template lido via listener real executa o resolver que lê o contexto computado da requisição (quickstart V6); (b) listagem de enumeração (`ResourceTemplate.list`) também observam o mesmo valor; (c) factory contada 1x/requisição mesmo quando a troca toca tools e resources; (d) N requisições POST `/mcp` concorrentes com headers distintos (`x-token: A…N`, quickstart V5): cada resposta reflete EXCLUSIVAMENTE seu próprio contexto — zero cruzamento (SC-005/G-C2). Nota de honestidade TDD: o plumbing de resources saiu na fundacional (T004), portanto estes testes podem passar de primeira; se algum falhar, é gap real e vira entrada do T008 *(todos passaram sem desvio: 157 testes verdes — casos US2 com contagem exata de POSTs vs. chamadas da factory)*

### Implementação da História 2

- [X] T008 Corrigir qualquer desvio revelado por T007 nos pontos de injeção existentes: `src/registration/resources.ts` (leitura template e collection list) ou o caminho de computação/injeção em `src/apollo/listener.ts` — mantendo as citações canônicas de data-model.md § 4 (invariantes) e contracts/plugin-context.md G-C1/G-C2; se T007 passou integralmente sem desvio, registrar a verificação (rodam todos os specs + cobertura ≥95%) e encerrar. Depende de T006/T007 *(sem desvio a corrigir — verificação registrada: suíte completa verde, 157 testes, statements 99.2%/branches 97.2%, ≥95% mantido)*

**Checkpoint**: US2 completa — resources com paridade total e isolamento comprovado sob concorrência.

---

## Fase 5: História de Usuário 3 — Rejeição cedo e sem vazamento (Prioridade: P3)

**Objetivo**: `context` não-função rejeitado síncronamente na fábrica com envelope canônico apontando o campo (FR-004/SC-003), e qualquer falha dentro da factory chega ao cliente apenas como erro estruturado genérico — conteúdo do contexto nunca em logs nem mensagens (FR-005/SC-004; spec US3 cenários 1–2).

**Teste independente**: Chamar `apolloMcpPlugin({ context: 'não-função' })` e observar a exceção canônica antes de qualquer efeito de rede; simular factory que lança texto sensível marcante e verificar ausência do texto na resposta visível ao cliente e em stdout/stderr.

### Testes da História 3 ⚠️ (escrever PRIMEIRO e garantir que FALHEM)

- [X] T009 Estender `src/apollo/options.spec.ts` com os casos QUE FALHAM da validação síncrona: `context: 'texto'`, `{}`, `42`, `[]` ⇒ `apolloMcpPlugin(...)` lança no instante da chamada (antes de abrir porta — asserts de efeito colateral como em plugin.spec) erro canônico `[graphql-schema-to-mcp] SCHEMA_ERROR: ...` com details/field `context`, sem stack trace, reutilizando `optionError` do módulo; nenhum code novo em `ERROR_CODES`. Em paralelo, criar os casos de vazamento em `src/apollo/context.spec.ts`: factory async que rejeita com `new Error('segredo-marcado-us3')` ⇒ tool call subsequente devolve envelope canônico `EXECUTION_ERROR` com mensagem fixa (sem 'segredo-marcado-us3' na resposta) e o texto nunca aparece em stdout/stderr capturados (spy de console). O caso de validação deve falhar antes da implementação; o de vazamento pinna o comportamento já projetado em T006 *(vermelho confirmado: 5 casos de validação não-função + teste G1 na fábrica vermelhos; passes G-C3/vazamento verdes como projetado — 6 falhas/28 passos no options.spec isolado)*

### Implementação da História 3

- [X] T010 Implementar o guard de validação em `validateApolloMcpOptions` (`src/apollo/options.ts`): rejeitar `context !== undefined && typeof context !== 'function'` com `optionError('context', …)` no padrão dos demais campos — restrição canônica de data-model.md § 2 (`ApolloMcpPluginOptions.context`) e contracts/plugin-context.md G-C4; ajustar `src/apollo/listener.ts` SOMENTE se T009 revelar vazamento real no caminho de falha da factory (a mensagem fixa determinística já sai de T006). Fazer os testes de T009 verdes; suíte completa verde com cobertura ≥95%; confirmar que o guard estático `src/apollo/optin.spec.ts` continua verde (sem import de `@apollo/server`). Depende de T006/T009 *(guard implementado em options.ts reutilizando optionError com field=context — sem code novo em ERROR_CODES; listener.ts NÃO precisou mudar pois T009 não revelou vazamento real. Verde: 166 testes, statements 99.4%/branches 97.3%, optin.spec.ts verde, `tsc --noEmit` OK)*

**Checkpoint**: US3 completa — fail-fast comprovado e superfície "sem vazamento" pinada por testes.

---

## Fase 6: Refinamento & Preocupações Transversais

**Propósito**: Exemplo executável real, documentação sincronizada (constituição) e validação ponta a ponta do quickstart.

- [X] T011 Estender o exemplo Apollo com contexto em `examples/apollo-server/server.ts` e `client.ts`: registrar `apolloMcpPlugin({ context })` lendo header personalizado (quickstart V7); cliente envia o header e afirma que a saída do resolver reflete o valor — roda contra Apollo REAL (devOnly; sem `@apollo/server` em `src/`). Depende de T006 *(V7 comprovado ponta-a-ponta: factory lê x-token do IncomingMessage bruto, greet ecoa EXATAMENTE o header; conexão sem header pinna G-C3; cliente saiu código 0 contra Apollo real — build:example limpo)*
- [X] T012 Sincronizar a documentação conforme research D7 e a política "Documentação sincronizada com o repositório": atualizar `README.md` (nova opção `context` + tipo exportado `ApolloMcpContextFactory` na seção da integração Apollo) e `AGENTS.md` (anotação da superfície aditiva e da relação com a feature 004). Arquivos distintos do T011 — paralelizável. Depende de T006 *(README: exemplo com `ApolloMcpContextFactory`, seção "Per-request context" ligada ao contracts/plugin-context.md, tabela de exemplos/scripts atualizada; AGENTS: nova seção da superfície aditiva 005 com relação explícita à feature 004)*
- [X] T013 Atualizar a versão no `package.json`: `1.0.2` → `1.1.0` (bump MINOR justificado pela superfície aditiva — research D7). Arquivo independente de T011/T012. Depende de todas as histórias *(package.json e package-lock.json sincronizados em 1.1.0; sem referência residual ao valor antigo fora dos artefatos da própria spec)*
- [X] T014 Executar o roteiro completo de `quickstart.md` (V1–V7) com critérios de saída: `npm test` verde com cobertura global ≥95%; `npx tsc --noEmit` e `npx tsc -p tsconfig.examples.json --noEmit` OK; `src/apollo/optin.spec.ts` verde (`grep -r "@apollo/server" src/` sem import em non-specs); exemplo V7 com cliente saindo código 0. Depende de T011–T013 *(validado: 166 testes verdes, statements 99.4%/branches 97.3%/functions+lines 100%; typecheck das duas árvores OK; guard estático limpo — zero import statements em src/, optin.spec verde; V7 re-executado ponta-a-ponta com cliente exit 0 contra Apollo real)*

**Checkpoint Final**: Recurso pronto para merge — evidência TDD, docs sincronizadas e quickstart validado.

---

## Dependências & Ordem de Execução

### Dependências entre Fases

- **Fase 1 (Setup)**: sem dependências — começa imediatamente
- **Fase 2 (Fundacional)**: depende da Fase 1; T003 [P] com T002 (arquivos de teste vs tipos); T004 depende de T002+T003 — BLOQUEIA todas as histórias
- **Fase 3 (US1)**: depende da Fase 2; dentro dela T005 (vermelho) → T006 (verde)
- **Fases 4–5 (US2/US3)**: ambas dependem de T006 (listener computando o contexto); US2 e US3 tocam arquivos distintos entre si (`context.spec.ts` estendido vs `options.spec.ts` + guard) e podem rodar em paralelo após US1
- **Fase 6**: depende das histórias; T011 ∥ T012 ∥ T013 (arquivos distintos), T014 por último

### Estratégia MVP Primeiro (Somente US1)

1. Fase 1 → Fase 2 concluídas (fundacional bloqueante)
2. T005 (vermelho) → T006 (verde, refatorar mantendo verde)
3. **PARE E VALIDE**: cliente MCP chama tool derivada e vê o contexto da requisição; factory conta 1x/request; sem `context`, nada muda (quickstart V1/V2)
4. Depois: US2 (resources + concorrência) e US3 (rejeição/vazamento) — em paralelo onde indicado, ou sequenciais por prioridade

### Exemplos de Execução Paralela

- **Na Fase 2**: T002 (tipos em `options.ts`/`index.ts`) ∥ T003 (testes em `schema-to-mcp.spec.ts`) — sem colisão de arquivos
- **Após US1**: T007–T008 [US2] ∥ T009–T010 [US3] (conjuntos de arquivos distintos; ambos dependem apenas do listener de T006)
- **Na fase final**: T011 (examples/) ∥ T012 (README/AGENTS) ∥ T013 (package.json); T014 somente ao final

## Notas

- Tarefas [P] = arquivos diferentes, sem dependências incompletas; cada história é completável e testável isoladamente
- Os testes DEVEM falhar antes da implementação correspondente (TDD — Princípio III); exceção documentada: T007 pode passar de primeira por design da fundacional — vermelhidade ali é evidência de gap, não burocracia
- Citações canônicas (data-model.md § N `Entidade.campo`, contracts/plugin-context.md G-Cx) prevalem sobre qualquer prosa; não duplicar restrições nos arquivos-alvo
- Conteúdo do contexto é sensível por padrão: nunca logar nem expor ao cliente em QUALQUER tarefa (research D5)
- O repositório de trabalho atual não é um repositório git — os passos de "commit após cada tarefa" do template ficam a cargo de quem versionar; tratar grupos lógicos como unidade de commit quando git existir
