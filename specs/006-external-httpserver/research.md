# Pesquisa (Fase 0): apolloMcpPlugin sobre http.Server Externo

**Data**: 2026-12-25 | **Spec**: [spec.md](./spec.md) | **Plano**: [plan.md](./plan.md)

Todas as incertezas do Contexto Técnico foram resolvidas nesta fase (nenhum NEEDS CLARIFICATION remanescente). Cada decisão segue o formato: Decisão / Racional / Alternativas consideradas.

---

## D1 — Mecanismo de anexação a um `http.Server` existente

**Decisão**: ao anexar (`serverWillStart`, após validação do schema), o plugin **captura e remove** os listeners atuais do evento `'request'` do servidor (`server.listeners('request')`) e instala **um único dispatcher** que:

1. Encaminha requisições cujo pathname é exatamente `/mcp` para o caminho MCP (guardas de método POST apenas; GET/DELETE→405; demais métodos→405; parsing do corpo; factory de contexto 005; transporte stateless por request; envelope canônico — tudo inalterado, reutilizando a lógica já existente em `src/apollo/listener.ts`);
2. Repassa **em ordem original** todas as demais requisições aos listeners preservados (`listener.call(server, req, res)`), garantindo o pass-through integral de FR-003. Se não havia listener preservado (servidor criado sem handler), a requisição cai no vácuo exatamente como o Node puro faria antes da anexação.

A captura acontece **uma única vez** por servidor anexado e o dispatcher permanece instalado até o shutdown (ver D4). O `pathname` é extraído exatamente como hoje (`req.url.split('?')[0]`), sem normalização nova — nenhuma regra de roteamento além do `/mcp` único é introduzida.

**Racional**: em Node, múltiplos listeners do evento `'request'` são **todos** invocados para cada requisição; um listener adicional que responda depois de outro ter finalizado a resposta produz `ERR_STREAM_ALREADY_WRITTEN` e corrida indeterminada — exatamente o cenário proibido por FR-003/US2. Remover-e-substituir com replay ordenado é o padrão consagrado para "middleware sobre http.Server puro" (sem Express no runtime do pacote, coerente com research D2 da feature 004). O dispatcher mantém a comparação de pathname em O(1) por requisição (meta de paridade do plan.md).

**Alternativas consideradas**:

- **Adicionar listener sem remover os existentes**: rejeitada — violaria FR-003/US2 pela razão acima (corrida entre listeners que escrevem na resposta).
- **Encadear como middleware estilo Express dentro do pacote**: rejeitada por YAGNI (Princípio IV) — nenhum framework entra no runtime; o replay ordenado resolve o mesmo problema com ~10 linhas de `node:http` puro.
- **Interceptar via `server.on('request', wrapper)` com prefixo e delegar ao handler "principal" por convenção**: rejeitada — não existe identificador padrão para "o handler principal"; a captura explícita é determinística.

## D2 — Detecção determinística de anexações duplicadas (FR-008)

**Decisão**: um **WeakMap module-scoped** (`attachedServers: WeakMap<http.Server, AttachRecord>`) vive em `src/apollo/listener.ts` e registra a instância do plugin que anexou cada servidor. Na anexação (`serverWillStart`), antes de qualquer efeito colateral além da captura de listeners, verifica-se `attachedServers.has(httpServer)`:

- **Presente** → lança erro canônico `SCHEMA_ERROR` com mensagem fixa determinística apontando o conflito (padrão `[graphql-schema-to-mcp] SCHEMA_ERROR: ... | field=httpServer`), abortando o startup dessa segunda instância conforme US1 scenario 4. Nenhuma rota é duplicada, nenhuma ordem de handlers existe para decidir.
- **Ausente** → anexa e grava a referência no WeakMap.

O registro é removido do WeakMap quando `serverWillStop()` (handlers de shutdown) conclui — não em `drainServer()`, que é gracioso e pode preceder um stop futuro. O servidor fechado/recebido por novo listen permanece reanexável depois de seu plugin anterior ter encerrado; até lá, qualquer nova tentativa falha deterministicamente.

**Racional**: WeakMap (a) não impede GC do `http.Server` do chamador — sem vazamento de memória que um Set/Map forte criaria; (b) compara por identidade de objeto, exatamente a semântica desejada ("o mesmo servidor"); (c) é determinístico e síncrono no ponto de verificação. O check acontece em `serverWillStart` (não na fábrica), porque duas fábricas legítimas sobre servidores **diferentes** podem ser construídas antes de qualquer startup — a duplicidade só existe quando o startup da segunda instância tenta anexar um servidor já ocupado, e é ali que o spec exige a rejeição.

**Alternativas consideradas**:

- **Propriedade no próprio objeto do servidor** (`server.__mcpAttached = true`): rejeitada — polui o objeto do chamador (visível via Object.keys/inspect), não é tipada e sobrevive à reutilização do objeto de formas indesejadas.
- **Set global forte**: rejeitada — vaza memória (servidores nunca coletados enquanto a referência viver).
- **Aceitar silenciosamente / last-write-wins**: rejeitada explicitamente pelo clarify Q1=opção A e por FR-008 (determinismo acima de conveniência).

## D3 — Semântica do `drainServer()` em modo externo: drain gracioso com contador de trocas (FR-005, Q2=opção A)

**Decisão**: o listener externo mantém um **contador de trocas aceitas** (`inFlight`), incrementado quando um `POST /mcp` passa pelos guardas de rota/método e validação de corpo (ou seja, exatamente quando a requisição foi "aceita" pelo endpoint) e decrementado na conclusão da resposta (`res.on('close')`). O estado do ciclo:

1. `drain()` marca o endpoint como **encerrando**: novas requisições `POST /mcp` subsequentes são recusadas com envelope canônico de mensagem fixa (`EXECUTION_ERROR`, "endpoint MCP encerrado"), sem nunca abortar algo já aceito;
2. A promessa devolvida por `drain()` resolve somente quando `inFlight === 0` — todas as trocas aceitas **antes** do drain concluíram naturalmente (respostas finalizadas, transports fechados via o existente `res.on('close')` → `transport.close()`);
3. O servidor do chamador **não é tocado**: nem `server.close()`, nem `closeAllConnections()`, nem destruição de keep-alive — essas ações existiam hoje só porque o listener dedicado era dono do próprio servidor (código a remover).

**Racional**: Q2=opção A exige que o drain nunca force encerramento de requisição aceita; com transporte stateless por request e `res.on('close')` já presente em `listener.ts`, o "concluída" é observável de forma confiável no Node. Recusar novas POSTs durante o encerramento preserva a semântica de "resolve após as trocas aceitas e em voo" (as recusas não são trocas aceitas). Sem contador, não há como saber quando resolver — `server.close()` do chamador é responsabilidade dele, jamais nossa.

**Alternativas consideradas**:

- **Reusar `server.close()` + `closeAllConnections()` do listener dedicado atual**: rejeitada — fecha conexões de outras rotas (violaria FR-003/US2 e o "chamador é dono" de US3) e abortaria trocas em voo (violaria Q2=opção A).
- **Drenar apenas por timeout/tentativas**: rejeitada — não-determinística; a constituição exige comportamento observável nos testes, e um contador resolve exatamente.
- **Esperar via eventos do próprio http.Server (`close` event)**: rejeitada — só dispara quando o servidor fecha (ato do chamador), não quando as trocas MCP terminam.

## D4 — Ciclo de vida após shutdown: endpoint encerrado, pass-through intacto, sem restauração de listeners

**Decisão**: após `serverWillStop()`/`stop()`:

- O dispatcher **permanece instalado** no servidor (restaurar os listeners originais seria frágil e imprevisível — o chamador pode ter adicionado/removido listeners depois da anexação; o evento `'request'` continua roteando fielmente: `/mcp` → recusa canônica "endpoint MCP encerrado"; demais rotas → replay aos listeners preservados, idênticas ao pré-anexação);
- Os handlers de shutdown são **idempotentes** (promessa única de drain já existente por design em D3; chamadas repetidas não lançam);
- O WeakMap de D2 remove o registro do servidor — a reanexação posterior por outra instância volta a ser aceita (determinística, ver D2);
- Nenhuma operação lança erro opaco se o chamador já fechou o servidor antes: as operações verificam estado vivo e são no-op seguras (caso de borda da spec).

**Racional**: US3 exige que o servidor fornecido continue respondendo requisições depois do shutdown do Apollo. Restaurar listeners originais criaria janela de comportamento diferente ao longo do tempo e contradiz a ausência de regras implícitas de roteamento; manter o dispatcher com recusa canônica é observável, determinístico e testável (SC-002/US3 scenario 1).

**Alternativas consideradas**:

- **Restaurar `server.listeners('request')` originais no stop**: rejeitada pela fragilidade acima (estado do servidor fora do nosso controle após a anexação) e porque exigiria guardar referência forte de listeners por mais tempo.
- **Remover o dispatcher no stop**: rejeitada — devolveria `/mcp` ao vácuo/handler original sem aviso; a recusa canônica explícita é diagnostics-friendly para quem verifica o contrato.

## D5 — Superfície de opções: `httpServer` obrigatório, remoção total de `port`, zero codes novos (FR-001/FR-006/FR-007)

**Decisão** em `src/apollo/options.ts`:

1. `ApolloMcpPluginOptions` perde `port?` e passa a declarar **`httpServer: http.Server`** (obrigatório, tipado pelo próprio `node:http` — sem import de `@apollo/server`); `serverName`/`serverVersion`/`context` permanecem como hoje.
2. `validateApolloMcpOptions` valida **síncronamente na fábrica**, em ordem determinística: (a) forma do objeto; (b) rejeição explícita de `port` presente — campo removido da superfície, qualquer valor ⇒ erro canônico `SCHEMA_ERROR` com `field=port` e mensagem de migração ("porta dedicada não existe mais; informe httpServer"), sem fallback que abra porta; (c) `httpServer` obrigatório e `instanceof http.Server` — senão `SCHEMA_ERROR` com `field=httpServer`; (d) validações existentes de `serverName`/`serverVersion`/`context`. O código TypeScript do exemplo/testes falha em compile-time via excess-property check; o passo (b) cobre a chamada JS sem tipos, exigida pelo caso de borda da spec.
3. `DEFAULT_MCP_PORT` e `ResolvedApolloMcpOptions.port` são **removidos**; as opções resolvidas congeladas passam a carregar apenas `serverName`, `serverVersion` e `context` (entidade conforme spec). A referência validada ao `http.Server` é retida pela instância da fábrica (closure em `plugin.ts`) e repassada ao módulo de anexação — não via options resolvidas.
4. Nenhum valor novo em `ERROR_CODES`: todos os modos de falha acima (server ausente/inválido, `port` explícito, duplicata) reutilizam `SCHEMA_ERROR`, seguindo a precedentemente documentada research D5 das features 004/005 — enum fechado permanece intocado.

**Racional**: validação síncrona na fábrica cumpre FR-001/FR-007 e SC-003 (falha sem efeitos colaterais); a ordem de validação documentada torna os testes determinísticos; rejeição explícita de `port` dá diagnóstico acionável exatamente onde o consumidor ainda espera o campo.

**Alternativas consideradas**:

- **Tratar `port` como unknown e ignorar silenciosamente**: rejeitada — viola FR-006 (exige rejeição determinística com erro canônico acionável; nenhum fallback implícito).
- **Aceitar servidor via parâmetro posicional da fábrica (`apolloMcpPlugin(server)`)**: rejeitada — preserva a superfície de options declarativa e a validação uniforme; opção obrigatória no objeto é compatível com o estilo atual (004/005) e trivialmente migrável.
- **`server.close()` defensivo se o servidor já estava fechado**: desnecessário — D4 já cobre operação segura em servidor fechado.

## D6 — Caminhos MCP, contexto (005) e mapping permanecem byte-a-byte equivalentes (FR-004)

**Decisão**: nenhuma regra de schema→MCP, transporte ou erro muda. O corpo atual do handler de requisição em `src/apollo/listener.ts` (`handleRequest`: guardas de pathname/método → leitura de corpo → JSON.parse com envelope `INVALID_INPUT` → factory de contexto 005 → `NodeStreamableHTTPServerTransport` novo por request com `sessionIdGenerator: undefined`/`enableJsonResponse: true` → `McpServer` via `schemaToMcp({ schema, mcpServer, contextValue })` → conexão → `transport.handleRequest`) é **extraído e reutilizado** como função pura do módulo de anexação — o que muda é apenas o ponto de entrada (dispatcher vs. callback do servidor dedicado). Quanto ao guard: a regra estrutural original ("nada em src/ importa @apollo/server") foi **revisada pelo mantenedor antes desta feature** (commit 007d3a0): `src/apollo/plugin.ts` passa a usar import SOMENTE DE TIPO do pacote (`ApolloServerPlugin`), e o guard estático `optin.spec.ts` já pinna exatamente essa exceção — nesta feature ele não é reescrito, apenas permanece verde. `schemaToMcp`, `errors.ts` e a barrel pública só mudam nos tipos de opção (D5).

**Racional**: FR-004 veda regra nova; o retest do contrato existente (405/404/malformed JSON/contexto) contra o dispatcher prova paridade em vez de repetir hipóteses. A reutilização por extração evita duplicação e mantém a cobertura ≥95% alcançável sem teste redundante.

**Alternativas consideradas**:

- **Duplicar o handler dentro do novo módulo**: rejeitada — duas cópias divergem; extração com testes existentes migrados preserva equivalência demonstrável (SC-004).
- **Deixar `listener.ts` criar um servidor e "engatar" ele no externo**: rejeitada — o servidor dedicado deixaria de existir por definição (FR-006: nenhum caminho do produto cria listener dedicado vinculado a porta).

## D7 — Topologia dos exemplos após a migração (e limites verificados do `@apollo/server` 6.0.1)

**Fatos verificados nesta fase** (não hipóteses):

- `startStandaloneServer` no `@apollo/server` **6.0.1 instalado cria internamente o próprio `http.Server`** (`dist/esm/standalone/index.js:40,113`) e **não aceita servidor externo** — as opções do tipo são apenas `context` e `listen` (`dist/esm/standalone/index.d.ts`). Não há subcaminho de middleware/export de express nesta versão (lista completa de `exports`: `.`, `./errors`, `./standalone`, `./plugin/*`).
- Mas `ApolloServer.start()` **é público** e dispara `plugin.serverWillStart(service)` para todos os plugins registrados (`dist/esm/ApolloServer.js:124 → 163`), de forma independente do listener standalone; `executeOperation` é público após `start()`.

**Decisão**: o exemplo `examples/apollo-server/` migra para a topologia **servidor único fornecido pelo chamador**:

1. O exemplo cria seu próprio `http.Server` (plain `node:http`) com uma rota mínima não-MCP (ex.: `/health`) — prova de pass-through visível ao mantenedor;
2. Constrói um `ApolloServer` real com o schema compartilhado e registra o plugin **já na construção**: `new ApolloServer({ schema, plugins: [apolloMcpPlugin({ httpServer })] })`;
3. `await server.start()` — ciclo de vida **real do Apollo** dispara `serverWillStart` → anexação em `/mcp` no servidor do exemplo (sem bind pelo plugin);
4. POSTs a `/graphql` são servidos via `server.executeOperation(...)` público; shutdown: `server.stop()` (drain/serverWillStop reais) e depois o encerramento do próprio servidor pelo chamador;
5. Remoções decorrentes: uso de `startStandaloneServer` e do shim local `examples/apollo-server/standalone.d.ts`; unificação de `GRAPHQL_PORT`/`MCP_PORT` em uma única `PORT` (default 4000) e atualização da URL default do `client.ts` para `http://127.0.0.1:4000/mcp`.

O exemplo `examples/express-http/` **não muda** (usa `schemaToMcp` direto, sem o plugin — fora do escopo funcional deste incremento). Os testes unitários/integração de `src/apollo/*.spec.ts` migram no mesmo incremento: chamadas `{ port }` → `{ httpServer }`, asserções de "listener ativo na porta X" → requisições reais ao servidor fornecido (suite a suite, conforme tasks da Fase 2).

**Racional**: mantém a promessa do AGENTS.md ("real-Apollo integration proof lives in examples/apollo-server/") sem depender de uma API que o Apollo 6 não oferece; a anexação é exercida pelo caminho real do lifecycle (`serverWillStart` via `start()`), e o pass-through/rota extra fica demonstrável em runtime.

**Alternativas consideradas**:

- **Frontend Express no exemplo de Apollo**: rejeitada — express já é devDependency do repo, mas adiciona superfície ao exemplo sem ganho; `node:http` puro basta e alinha com "sem framework no caminho do pacote".
- **Manter Apollo standalone + segunda porta para o MCP (chamador faz listen num servidor vazio só para o plugin)**: rejeitada — preservaria exatamente o anti-pattern que a feature elimina (dedicação de porta ao MCP), não provando US1/SC-001.
- **Abandonar o `ApolloServer` real no exemplo e usar só schema+resolvers**: rejeitada — perde a prova de integração com o lifecycle real do Apollo, valor explícito das features 004/005.

---

## Resumo das decisões (gate de saída da Fase 0)

| # | Tema | Decisão | Spec coberta |
|---|------|---------|--------------|
| D1 | Anexação ao servidor externo | Captura+remoção de listeners 'request' → dispatcher único com replay ordenado | FR-002, FR-003, US1/US2 |
| D2 | Duplicatas | WeakMap module-scoped; rejeição canônica `SCHEMA_ERROR field=httpServer` em serverWillStart | FR-008, Q1=A, US1 s4 |
| D3 | Drain gracioso | Contador de trocas aceitas; recusa canônica de novas POSTs durante encerramento; servidor do chamador intocado | FR-005, Q2=A, US3 s1 |
| D4 | Pós-shutdown | Dispatcher permanece; `/mcp` → recusa fixa; demais rotas inalteradas; idempotência + no-op em servidor fechado | FR-005, US3, caso de borda |
| D5 | Opções | `httpServer` obrigatório validado na fábrica; `port` rejeitado explicitamente em runtime; zero codes novos | FR-001/006/007, SC-003 |
| D6 | Equivalência MCP | Extração e reutilização integral do handler atual; guard estático intocado | FR-004, Princípio I/II |
| D7 | Exemplos | Apollo real via `start()` + servidor único do chamador; express-http inalterado | SC-001, AGENTS.md quickstart |

**Nenhum NEEDS CLARIFICATION remanescente.** Próxima fase: data-model, contratos e quickstart (Fase 1).
