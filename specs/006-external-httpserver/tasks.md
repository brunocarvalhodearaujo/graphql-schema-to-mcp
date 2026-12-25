---

description: "Lista de tarefas de implementação do recurso 006-external-httpserver"
---

# Tarefas: apolloMcpPlugin sobre http.Server Externo

**Entrada**: Documentos de design de `/specs/006-external-httpserver/` (plan.md, spec.md, research.md, data-model.md, contracts/external-httpserver-plugin.md, quickstart.md)

**Pré-requisitos**: plan.md ✅, spec.md ✅ (3 histórias: US1 P1, US2 P1, US3 P2), research.md ✅ (D1–D7), data-model.md ✅, contracts/ ✅, quickstart.md ✅

**Testes**: OBRIGATÓRIOS — a constituição (Princípio III) exige TDD não-negociável; cada par teste→implementação segue vermelho → verde → refatorar mantendo a suíte inteira verde e a cobertura global ≥95% (threshold do jest). Testes sempre em `src/**\/*.spec.ts` (gotcha de descoberta do Jest — nunca `tests/`).

**Organização**: Tarefas agrupadas por história de usuário para implementação/testes independentes. Esta feature é uma **mudança incompatível (escopo MAJOR)**: a remoção de `port` força a migração de 100% das construções `{ port }` do repositório NO MESMO incremento (SC-004) — janelas vermelhas intermediárias são o estado TDD esperado, não regressão.

## Formato: `[ID] [P?] [História] Descrição`

- **[P]**: Pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa incompleta)
- **[História]**: Vínculo com a história do spec.md (US1, US2, US3)
- Caminhos exatos nas descrições; citações canônicas `data-model.md § N (Entidade.campo)` e `contracts/external-httpserver-plugin.md G-Ex` em vez de prosa duplicada

## Convenções de Caminho

- Projeto único: código em `src/`, exemplos em `examples/`. Testes colocalizados em `src/**/*.spec.ts`.
- Regra de import do `@apollo/server` **revisada** (decisão do mantenedor, commit `007d3a0`): `src/apollo/plugin.ts` é tipado com os tipos do pacote EXCLUSIVAMENTE via import de tipo (`import { type ApolloServerPlugin }`), apagado em runtime; todo o resto de `src/` permanece livre do pacote. O guard estático `src/apollo/optin.spec.ts` foi atualizado para pinar exatamente essa exceção e deve permanecer verde ao final de cada tarefa. Gotcha correlato (TS2719): os testes NÃO importam tipos do pacote — as duas árvores de declaração do graphql@17 (`index.d.ts` CJS vs `index.d.mts` ESM) produzem identidades nominais distintas ao cruzar tipos; fakes usam forma estrutural local.
- Nenhum novo code em `ERROR_CODES`: reutilizar `SCHEMA_ERROR`/`INVALID_INPUT`/`EXECUTION_ERROR` via os helpers existentes de `src/errors.ts` (research D5; contratos G-E7).
- Sem ferramenta de lint/format no repo (não existem scripts ESLint/Prettier): aderência apenas ao `.editorconfig` (2 espaços, LF, newline final) — não inventar comandos.
- Nunca adicionar `--experimental-vm-modules` ao script jest (AGENTS.md: quebra duas suítes existentes; Apollo v6 é ESM-only).
- Bind/close de servidor pertence SEMPRE ao chamador: nenhum task pode introduzir `listen()`/`close()` do plugin sobre o `httpServer` recebido (contracts G-E1).

---

## Fase 1: Configuração (Infraestrutura Compartilhada)

**Propósito**: Baseline verde antes da mudança incompatível — nenhuma dependência nova é necessária (plan.md, Contexto Técnico; Princípio IV/YAGNI).

- [X] T001 Capturar o baseline sem alterar arquivos: rodar `npm test` e `npx tsc --noEmit`; ambos devem passar com cobertura global ≥95% como estado de referência das fases seguintes (scripts em `package.json`). **Conflito resolvido antes da captura**: HEAD continha o commit `007d3a0` (tipagem do plugin via tipos do pacote), que violava a regra estrutural herdada e deixava 4 suítes vermelhas; com aprovação explícita do mantenedor ("manter 007d3a0 como está"), a reconciliação aprovada consistiu em: guard `optin.spec.ts` atualizado com a exceção de import-de-tipo pinada, docblocks de `plugin.ts` corrigidos, e fakes dos testes migrados para forma estrutural local (evitando TS2719 entre as árvores duplas de tipos do graphql). Resultado medido: 12/12 suítes, 166/166 testes, cobertura 99,2% stmts / 96,9% branches / 100% funcs & lines; `tsc --noEmit` limpo nas duas árvores.

---

## Fase 2: Fundacional (Pré-requisitos Bloqueantes)

**Propósito**: Superfície de opções nova + mecanismo de anexação compartilhado — DEVE estar completa antes de qualquer história, pois US1/US2/US3 constroem o plugin com `httpServer` e dependem do dispatcher que roteia `/mcp`. Inclui a migração mecânica das construções `{ port }` em toda a árvore (SC-004).

### Testes da Fundação ⚠️ (escrever PRIMEIRO e garantir que FALHEM)

- [X] T002 Reescrever `src/apollo/options.spec.ts` para o contrato novo, removendo asserções amarradas a `port`/`DEFAULT_MCP_PORT` e escrevendo os casos QUE FALHAM: (a) factory sem `httpServer` ⇒ erro canônico síncrono `[graphql-schema-to-mcp] SCHEMA_ERROR: ...` com campo `httpServer`, lançada no instante da chamada antes de qualquer efeito; (b) `httpServer` não-instância-de-`http.Server` (string, objeto plano, classe arbitrária) ⇒ mesma rejeição canônica com campo apontado; (c) presença explícita do campo removido `{ port: 3001 }` em JS sem tipos ⇒ erro canônico com campo `port` e mensagem de migração (nenhum fallback que abra porta); (d) validações existentes de `serverName`/`serverVersion`/`context` permanecem byte a byte idênticas (regressão pinada). Citação canônica: data-model.md § 1 (`ApolloMcpPluginOptions.httpServer` obrigatório; remoção de `ApolloMcpPluginOptions.port`). Suite fica vermelha por design até T003/T004
    - Nota T002 (2026-12-25): suíte reescrita e verificada VERMELHA em isolamento — 14/35 falhas por asserção em runtime (zero diagnostics TS; cast `as never` no objeto inteiro, não em valores internos). As 21 regressões pinadas (serverName/serverVersion/context + resolução do package.json) seguem verdes. Ordem D5 fixada nos testes: campo ausente/nulo → `port` presente (com mensagem de migração apontando `httpServer`) → `httpServer instanceof http.Server` → campos existentes; `port: undefined` explícito conta como AUSENTE (fronteira testada). Snapshot adensado exigido por data-model § 1: `toEqual({ serverName, serverVersion, context })` sem chave `port`.

### Implementação da Fundação

- [ ] T003 Implementar a superfície em `src/apollo/options.ts`: remover `port` e `DEFAULT_MCP_PORT`; declarar `httpServer: http.Server` obrigatório tipado via `node:http`; validação síncrona determinística na ordem de research D5 (forma do objeto → rejeição explícita de `port` presente com mensagem de migração → `httpServer instanceof http.Server` → campos existentes); adensar `ResolvedApolloMcpOptions` para apenas `serverName`/`serverVersion`/`context` congelado (data-model.md § 1, linha da tabela — snapshot sem mais `port` nem modo de serviço); manter o padrão `optionError`/envelope canônico sem code novo. Sincronizar o barrel `src/index.ts` (re-exports do tipo atualizado; nenhum nome removido exportado permanece). Fazer os casos novos de T002 verdes em isolamento (`npx jest src/apollo/options.spec.ts`). Citações: data-model.md § 1 (`ApolloMcpPluginOptions.httpServer`, remoção de `ApolloMcpPluginOptions.port`, `ResolvedApolloMcpOptions` adensado); contracts/external-httpserver-plugin.md "Assinatura". Depende de T002 *(nesta tarefa isolada a árvore principal ainda não compila integralmente — `listener.ts`/`plugin.ts` referenciam o campo removido; a compilação completa da árvore restaure-se com T004, dentro do mesmo incremento conforme SC-004)*
- [ ] T004 Implementar o mecanismo de anexação e migrar as construções da árvore: em `src/apollo/listener.ts`, extrair o handler por requisição atual (`handleRequest`: guardas de pathname/método → corpo JSON → factory 005 → transporte stateless → `schemaToMcp`) em função interna reutilizável SEM alteração de comportamento (research D6); remover a criação/bind do servidor dedicado e instalar no `httpServer` recebido um dispatcher único que captura+remove os listeners `'request'` existentes e roteia pathname exatamente `/mcp` para o handler extraído, repassando as demais requisições aos listeners preservados em ordem original (data-model.md § 2 (`AttachRecord.listeners`) e § 5 invariante 2; research D1); registrar a instância no `WeakMap<http.Server, AttachRecord>` module-scoped antes de qualquer outro efeito (data-model.md § 2 (`attachedServers`); contracts G-E3 parcialmente — o registro; a rejeição da segunda anexação é coberta na US1/T006). Atualizar a mensagem de startup para não fabricar porta (modo externo não tem porta própria). Migrar as construções `{ port }` → `{ httpServer: servidorReal() }` em `src/apollo/plugin.spec.ts`, `src/apollo/lifecycle.spec.ts` e `src/apollo/context.spec.ts` (SC-004 — mesma incrementação), trocando asserções de bind por requisições reais ao servidor fornecido. Depende de T003 *(critério de saída: `npx tsc --noEmit` limpo nas duas árvores; suíte verde exceto casos específicos de história ainda vermelhos — rejeição de duplicata (T005) e semântica de drain (T009))*

**Checkpoint**: Fundação pronta — opções canônicas validadas, dispatcher de anexação instalado com pass-through ordenado e árvore 100% migrada para `httpServer`; histórias podem começar.

---

## Fase 3: História de Usuário 1 — Servir o endpoint MCP num servidor HTTP já existente (Prioridade: P1) 🎯 MVP

**Objetivo**: O `POST /mcp` é servido no `httpServer` do chamador com as tools derivadas do schema, sem o plugin abrir/vincular porta própria; valores inválidos falham síncronamente na fábrica e anexações duplicadas são rejeitadas deterministicamente (FR-001/FR-002/FR-007/FR-008; spec US1 cenários 1–4).

**Teste independente**: Criar `http.Server` próprio (sem bind pelo plugin), registrar o plugin com ele, fazer UMA chamada de ferramenta via `POST /mcp` nesse servidor e a resposta provar que o MCP está servido onde o chamador escolheu — sem nenhum outro componente além do adaptador.

### Testes da História 1 ⚠️ (escrever PRIMEIRO e garantir que FALHEM)

- [ ] T005 [US1] Estender `src/apollo/plugin.spec.ts` com os casos QUE FALHAM da US1: (a) POST `/mcp` JSON-RPC válido executando a tool derivada do schema no servidor fornecido (US1 c1; contracts G-E4); (b) spies em `server.listen`/`server.close` provando que o plugin nunca os chama (FR-005; contracts G-E1); (c) fábrica com `httpServer` inválido falha SÍNCRONAMENTE antes de qualquer efeito colateral, sem criar listener dedicado (US1 c3/SC-003); (d) segunda instância do plugin anexando o MESMO servidor no `serverWillStart` ⇒ startup abortado com erro canônico `SCHEMA_ERROR` campo `httpServer` apontando o conflito, sem dupla execução nem ordem não-determinística de handlers (US1 c4/FR-008). Citações: contracts/external-httpserver-plugin.md G-E1/G-E3; data-model.md § 2 (`attachedServers`) e § 4 (tabela de erros — linha da duplicata). Deve falhar em (d) pelo menos (registro existe desde T004, mas a rejeição na anexação ainda não foi implementada); (a)–(c) podem passar de primeira se o dispatcher de T004 estiver correto — vermelhidade ali é gap real e vira entrada do T006

### Implementação da História 1

- [ ] T006 [US1] Corrigir/implementar os desvios revelados por T005: verificação `attachedServers.has(httpServer)` antes de qualquer efeito em `serverWillStart` com rejeição canônica determinística (research D2; contracts G-E3), remoção da mensagem de startup que mencione porta dedicada se ainda presente em `src/apollo/listener.ts`/`plugin.ts`, e hardening do caminho síncrono da fábrica em `src/apollo/plugin.ts` conforme research D5. Fazer T005 verde; suíte completa verde com cobertura ≥95%; confirmar `src/apollo/optin.spec.ts` intacto/verde. Depende de T004/T005 *(MVP completo: MCP servido no servidor do chamador, sem bind, duplicatas rejeitadas)*

**Checkpoint**: Nesta altura a US1 deve estar totalmente funcional e testável isoladamente (validável via quickstart — seção "Uso mínimo").

---

## Fase 4: História de Usuário 2 — Rotas existentes do servidor não são interferidas (Prioridade: P1)

**Objetivo**: Anexar o MCP ao servidor existente não altera NENHUMA requisição que não vise `/mcp` — pass-through integral e idêntico ao comportamento pré-anexação (FR-003; spec US2 cenários 1–3; SC-002).

**Teste independente**: Criar servidor com handler próprio (rota de teste devolvendo texto), anexar o plugin e verificar: outras rotas respondem exatamente como antes; `/mcp/x` segue as regras vigentes do contrato 004 sem interceptar o original quando houver handler; POST `/mcp` com JSON malformado devolve erro canônico em linha única sem internals.

### Testes da História 2 ⚠️ (escrever PRIMEIRO; vermelhidade é evidência de gap)

- [ ] T007 [US2] Criar `src/apollo/passthrough.spec.ts` com os casos QUE FALHAM/pinam a US2: (a) rota existente idêntica antes e depois do registro do plugin — resposta, headers e status conferidos byte a byte (US2 c1/SC-002); (b) múltiplos listeners `'request'` registrados no servidor ANTES da anexação são replays em ordem original — o primeiro a responder vence e nenhum `ERR_STREAM_ALREADY_WRITTEN` ocorre (data-model.md § 5 invariante 2; research D1); (c) caminho `/mcp/x` sem handler cai no comportamento do contrato 004/005 para caminhos desconhecidos, sem suprimir o handler original quando um existir (US2 c2); (d) POST `/mcp` com corpo JSON malformado ⇒ envelope canônico `INVALID_INPUT` em uma única linha, sem vazar internals (US2 c3). Nota de honestidade TDD: guardas de pathname já existem desde a feature 004 — se algum caso passar de primeira, registrar a verificação; falha real vira entrada do T008

### Implementação da História 2

- [ ] T008 [US2] Corrigir qualquer desvio revelado por T007 no dispatcher de `src/apollo/listener.ts` (ex.: comparação de pathname com `?query`, ordem de replay, interação com keep-alive), mantendo as citações canônicas de data-model.md § 5 invariante 2 e contracts G-E2/G-E4; se T007 passou integralmente sem desvio, registrar a verificação (suíte completa + cobertura ≥95%) e encerrar. Depende de T006/T007

**Checkpoint**: US2 completa — rotas do chamador intocadas sob prova de contrato; SC-002 coberto por testes.

---

## Fase 5: História de Usuário 3 — Ciclo de vida e propriedade do servidor permanecem com o chamador (Prioridade: P2)

**Objetivo**: O plugin nunca fecha/vincula o servidor do chamador; `drainServer()` é gracioso (trocas aceitas concluem antes de resolver), handlers de shutdown são idempotentes e seguros — inclusive com servidor já fechado (FR-005; spec US3 cenários 1–3; Q2=opção A).

**Teste independente**: Registrar o plugin com servidor próprio, simular `drainServer()`/`serverWillStop()` e verificar: servidor continua vivo depois; trocas POST `/mcp` em voo no momento do drain concluem antes da promessa resolver; chamadas repetidas não lançam. Nada depende de bind pelo plugin.

### Testes da História 3 ⚠️ (escrever PRIMEIRO e garantir que FALHEM)

- [ ] T009 [US3] Migrar `src/apollo/lifecycle.spec.ts` para o modo externo com os casos QUE FALHAM: (a) trocas `POST /mcp` aceitas e em voo no momento do `drainServer()` concluem NATURALMENTE antes da promessa resolver — sem abortos, sem `closeAllConnections()` tocando conexões alheias (US3 c1/FR-005; contracts G-E5); (b) servidor fornecido continua respondendo rotas não-MCP depois de `serverWillStop()` (US3 c1; contracts G-E6); (c) handlers repetidos são idempotentes e não lançam; (d) servidor já fechado pelo chamador antes do shutdown ⇒ no-op seguro, sem erro opaco (caso de borda da spec); (e) POST `/mcp` após encerramento completo ⇒ envelope canônico `EXECUTION_ERROR` de mensagem fixa ("endpoint MCP encerrado"), demais rotas inalteradas. Citações: data-model.md § 2 (`inFlight`, `state`) e § 5 invariantes 3–4; contracts G-E5/G-E6

### Implementação da História 3

- [ ] T010 [US3] Implementar a máquina de estados + drain gracioso em `src/apollo/listener.ts`/`plugin.ts`: contador `inFlight` incrementado quando o POST `/mcp` passa guardas+validação de corpo e decrementado no `res.on('close')`; transições `active → closing → stopped` recusando novas POSTs com a mensagem canônica fixa; `drain()` resolve ⇔ `inFlight === 0` sem tocar em conexões do chamador; remover o caminho dedicado de `closeServer()`/`closeAllConnections()` (research D3/D4); remoção da entrada do servidor no `attachedServers` ao concluir `serverWillStop()`, mantendo handlers idempotentes e a forma `{ drainServer, serverWillStop }` estável para o `GraphQLServerListener` v6. Citações: data-model.md § 2 (`inFlight`, `state`, remoção de `attachedServers`) e research D4. Depende de T008/T009
- [ ] T011 [P] [US3] Migrar as construções remanescentes em `src/apollo/context.spec.ts` para `{ httpServer }` preservando TODAS as asserções da feature 005 (contexto computado 1x/requisição aceita, isolamento sob concorrência, envelope fixo na falha da factory — paridade G-C) e estender `src/apollo/options.spec.ts` se a interação `httpServer`+`context` revelar caso de validação não coberto. Arquivo independente do T009/T010 — paralelizável após a US1. Depende de T006

**Checkpoint**: US3 completa — ciclo de vida integralmente propriedade do chamador, drain gracioso comprovado, 005 paridade preservada na nova superfície.

---

## Fase 6: Refinamento & Preocupações Transversais

**Propósito**: Exemplo executável na topologia de servidor único (research D7), documentação sincronizada (constituição) e validação ponta a ponta do quickstart — incluindo a nota de migração do escopo MAJOR (FR-006).

- [ ] T012 Migrar `examples/apollo-server/server.ts` para a topologia de servidor único do research D7: criar o próprio `http.Server` (`node:http` puro) com rota mínima não-MCP (ex.: `/health`) como prova de pass-through; construir `ApolloServer` REAL registrando `plugins: [apolloMcpPlugin({ httpServer })]`; iniciar via `server.start()` (ciclo de vida genuíno → `serverWillStart` anexo); servir POSTs a `/graphql` via `server.executeOperation(...)` público; unificar `GRAPHQL_PORT`/`MCP_PORT` em uma única `PORT` (default 4000) com shutdown gracioso (`server.stop()` e depois close do próprio servidor pelo chamador). Remover o import de `startStandaloneServer`. Depende de T010/T011
- [ ] T013 [P] Deletar o shim de tipos `examples/apollo-server/standalone.d.ts` (subcaminho não utilizado após T012) e atualizar `examples/apollo-server/client.ts`: URL default para `http://127.0.0.1:4000/mcp`, mantendo `--url`, os asserts do header `x-token` (eco de `greet`) e o pin G-C3 sem conexão com token inalterados. Arquivos distintos do T012 — paralelizável. Depende de T006
- [ ] T014 [P] Sincronizar a documentação conforme FR-006/spec Premissa 5: `README.md` (seção da integração Apollo sem porta dedicada; exemplo com `httpServer`; nota MAJOR), `AGENTS.md` (substituir referências a `port`/listener dedicado pela superfície nova + gotcha de migração) e `examples/apollo-server/README.md` se aplicável; nenhuma mudança em docs que reafirme comportamento de bind pelo plugin. Adesão ao `.editorconfig` apenas — não criar tooling de lint. Arquivos distintos do T012/T013 — paralelizável. Depende de T006
- [ ] T015 Redigir a nota de migração do escopo MAJOR (tabela "antes → depois" já esboçada no quickstart.md) em `CHANGELOG.md` se existir no repo, caso contrário em seção própria do README: remoção do campo `port`, obrigatoriedade de `httpServer`, rejeição canônica para quem ainda passa `port`, e o comando de migração. **Não bumpar a versão no `package.json` sem aprovação explícita do mantenedor** (decisão registrada na spec — escopo MAJOR 1.x → 2.x pendente de confirmação). Depende de T014
- [ ] T016 Executar o roteiro completo do quickstart.md com os critérios de saída da spec: `npm test` verde com cobertura global ≥95% nas suítes migradas; `npx tsc --noEmit` e `npx tsc -p tsconfig.examples.json --noEmit` OK; `src/apollo/optin.spec.ts` verde (guard revisado: único uso do pacote em `src/` é o import de tipo aprovado em `plugin.ts`); exemplo `npm run example:apollo` + `npm run example:apollo:client` ponta a ponta com o cliente saindo código 0 na porta única; `grep -rn "DEFAULT_MCP_PORT" src/ examples/` sem resultados; nenhum `--experimental-vm-modules` no script jest. Depende de T012–T015

**Checkpoint Final**: Recurso pronto para merge — evidência TDD em cada história, docs sincronizadas, quickstart validado e nota MAJOR preparada.

---

## Dependências & Ordem de Execução

### Dependências entre Fases

- **Fase 1 (Setup)**: sem dependências — começa imediatamente
- **Fase 2 (Fundacional)**: depende da Fase 1; T002 → T003 → T004 em sequência estrita (mesma cadeia de arquivos `options.ts`/`listener.ts`); BLOQUEIA todas as histórias
- **Fase 3 (US1)**: depende da Fase 2; T005 (vermelho) → T006 (verde)
- **Fase 4 (US2)**: depende de T006 (dispatcher funcionando); T007 → T008. Toca `listener.ts` — sequencial após US1, sem sobreposição com US3
- **Fase 5 (US3)**: depende de T008; T009 → T010 estritos (ambos tocam `listener.ts`); T011 [P] pode rodar em paralelo a T009/T010 (arquivos distintos: `context.spec.ts`/`options.spec.ts`)
- **Fase 6**: depende das histórias; T012 ∥ T013 ∥ T014 (arquivos distintos), T015 após T014, T016 por último

### Estratégia MVP Primeiro (Somente US1)

1. Fase 1 → Fase 2 concluídas (fundacional bloqueante; árvore compilando e migrada)
2. T005 (vermelho — duplicatas pelo menos) → T006 (verde, refatorar mantendo verde)
3. **PARE E VALIDE**: `POST /mcp` no servidor do chamador executa a tool; spies provam ausência de `listen`/`close`; segunda instância rejeitada com erro canônico (quickstart "Uso mínimo")
4. Depois: US2 (pass-through) e US3 (ciclo de vida/drain) — sequenciais por tocar `listener.ts`, exceto T011 em paralelo

### Exemplos de Execução Paralela

- **Na Fase 5**: T011 [US3] ∥ (T009 → T010) [US3] — conjuntos de arquivos distintos
- **Na fase final**: T012 (`examples/.../server.ts`) ∥ T013 (`client.ts` + deleção do shim) ∥ T014 (`README.md`/`AGENTS.md`); T015 e T016 somente ao final

## Notas

- Tarefas [P] = arquivos diferentes, sem dependências incompletas; cada história é completável e testável isoladamente
- Os testes DEVEM falhar antes da implementação correspondente (TDD — Princípio III); exceção documentada: casos que passam de primeira por design da fundacional (T005(a)–(c), T007) pinam comportamento já projetado — vermelhidade ali é evidência de gap, não burocracia
- Janela vermelha entre T003 e T004 (árvore principal fora do ar até T004) é inerente à remoção incompatível de `port` e sancionada por SC-004 (migração no mesmo incremento) — nunca abrir PR com a árvore quebrada
- Citações canônicas (data-model.md § N `Entidade.campo`, contracts/external-httpserver-plugin.md G-Ex) prevalecem sobre qualquer prosa; não duplicar restrições nos arquivos-alvo
- Uso do `@apollo/server` em `src/`: somente o import de tipo aprovado em `plugin.ts` (commit 007d3a0 — regra estrutural revisada); nenhuma tarefa pode alargar essa exceção, e `express` permanece apenas como devDependency dos exemplos (não usar no runtime do pacote)
- Versão do pacote: bump MAJOR NÃO automático — T015 prepara a nota, bump só com aprovação explícita
