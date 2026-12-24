---

description: "Lista de tarefas de implementação do recurso 004-apollo-server-plugin"
---

# Tarefas: Integração Apollo Server como plugin

**Entrada**: Documentos de design de `/specs/004-apollo-server-plugin/` (plan.md, spec.md, research.md, data-model.md, contracts/apollo-plugin.md, quickstart.md)

**Pré-requisitos**: plan.md ✅, spec.md ✅ (3 histórias: US1 P1, US2 P2, US3 P3), research.md ✅, data-model.md ✅, contracts/ ✅

**Testes**: OBRIGATÓRIOS em todas as tarefas de implementação — a constituição (Princípio III) e a FR-008 exigem TDD rigoroso; cada par teste→implementação segue vermelho → verde → refatorar.

**Organização**: Tarefas agrupadas por história de usuário para implementação/testes independentes.

## Formato: `[ID] [P?] [História] Descrição`

- **[P]**: Pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa incompleta)
- **[História]**: Vínculo com a história do spec.md (US1, US2, US3)
- Caminhos exatos nas descrições; testes colocalizados em `src/` (gotcha Jest do AGENTS.md — nunca `tests/`)

## Convenções de Caminho

- Projeto único: código em `src/`, exemplos em `examples/`. Testes em `src/**/*.spec.ts`.
- Restrição estrutural transversal a TODAS as tarefas de implementação: **nada em `src/` importa `@apollo/server`** (nem valor, nem tipo — research D2); `@apollo/server` aparece apenas em `package.json` (devDependencies), testes e exemplos.

---

## Fase 1: Configuração (Infraestrutura Compartilhada)

**Propósito**: Alinhar o grafo de dependências com o research D3 antes de qualquer código novo, sem alterar comportamento nenhum ainda.

- [X] T001 Capturar baseline verde sem alterar nenhum arquivo: rodar `npm test` e `npx tsc --noEmit` no estado atual do repositório; registrar resultado (ambos devem passar) como referência para as fases seguintes
- [X] T002 Promover `@modelcontextprotocol/node` de `devDependencies` para `dependencies` no `package.json` (faixa `^2.1.3`, conforme research D3); NENHUM campo `exports` é adicionado ao `package.json` (decisão registrada em data-model.md § 4)
- [X] T003 Adicionar `@apollo/server` como devDependency no `package.json` (`^6.0.1`, peer `graphql ^17.1.0` — research D3) e rodar `npm install`; confirmar que `npx tsc --noEmit` e `npm test` continuam verdes (baseline T001)

---

## Fase 2: Fundacional (Pré-requisitos Bloqueantes)

**Propósito**: Tipos estruturais + validação de opções — usados por TODAS as histórias. Sem esta fase, nenhuma história começa.

- [X] T004 Escrever os testes QUE FALHAM para validação de opções em `src/apollo/options.spec.ts`: cada campo inválido (`port` fora de faixa, `serverName`/`serverVersion` vazios ou não-string) lança erro no formato canônico `[graphql-schema-to-mcp] SCHEMA_ERROR: ...` via os helpers existentes de `src/errors.ts`, sem stack trace; nenhum novo code adicionado ao enum `ERROR_CODES` (research D5). Usar fake mínimo `{ schema }` apenas se necessário para instanciar
- [X] T005 Implementar tipos e validação em `src/apollo/options.ts`: interface `ApolloMcpPluginOptions` e helper de validação, citando as restrições canônicas de data-model.md § 1 (`ApolloMcpPluginOptions.port`: inteiro > 0 e ≤ 65535, default 3001; `serverName`: string não vazia, default `'graphql-schema-to-mcp'`; `serverVersion`: string não vazia, default = versão do pacote lida de `package.json`) — tipos estruturais apenas, SEM import de `@apollo/server` (research D2); validar que os testes de T004 ficam verdes

**Checkpoint**: Fundação pronta — as histórias podem começar; `npm test` verde com o novo módulo coberto.

---

## Fase 3: História de Usuário 1 — Consumidor Apollo expõe tools/resources MCP (Prioridade: P1) 🎯 MVP

**Objetivo**: Fábrica do plugin + listener HTTP dedicado que servem, via `POST /mcp`, exatamente os artefatos que `schemaToMcp` produz para o schema do Apollo (FR-001/FR-002, SC-001).

**Teste independente**: Iniciar um servidor/falso-serviço com um schema fictício (uma Query e uma Mutation), registrar o plugin via `serverWillStart`, conectar um cliente MCP streamable a `http://localhost:<port>/mcp` e verificar descoberta 1:1 + execução — sem nenhum outro componente da biblioteca além do adaptador.

### Testes da História 1 ⚠️ (escrever PRIMEIRO e garantir que FALHEM)

- [X] T006 [P] [US1] Escrever os testes QUE FALHAM em `src/apollo/plugin.spec.ts`: (a) `apolloMcpPlugin(options?)` retorna objeto estruturalmente compatível com `{ serverWillStart }` conforme contracts/apollo-plugin.md ("Assinatura"); (b) `serverWillStart(service)` com service fake `{ schema }` abre o listener na porta configurada e devolve handlers de shutdown; (c) cliente MCP conectado ao endpoint lista tools/resources com paridade 1:1 com a saída de `schemaToMcp({ schema, ... })` para o mesmo schema (SC-001); (d) chamada de tool com entrada válida retorna formato padrão MCP sem internals do Apollo/hospedeiro; (e) entrada inválida produz envelope canônico sem stack trace (US1 cenário 3 / SC-004 parcial). Rotas fora de `POST /mcp` não respondem como endpoint MCP (contracts G6)

### Implementação da História 1

- [X] T007 [P] [US1] Implementar o listener dedicado em `src/apollo/listener.ts`: `http.Server` (`node:http`) bound na porta de options; único roteamento `POST /mcp`; por request, novo `NodeStreamableHTTPServerTransport` (`sessionIdGenerator: undefined`, `enableJsonResponse: true`) + novo `McpServer` populado via `schemaToMcp({ schema, mcpServer })` (research D4/D6 — estado zero entre requests); registro local de recursos abertos; `close()` idempotente (chamar duas vezes não lança). Citar data-model.md § 3 (ciclo do listener dedicado) e contracts/apollo-plugin.md G4/G6
- [X] T008 [US1] Implementar a fábrica em `src/apollo/plugin.ts`: `apolloMcpPlugin(options?)` valida opções via módulo da Fase 2, captura `service.schema` em `serverWillStart`, constrói o listener e devolve `{ drainServer, serverWillStop }`; falhas de validação propagam como rejeição (research D1/D5). Citar contracts/apollo-plugin.md G1/G2 e data-model.md § 2. Depende de T005 e T007
- [X] T009 [US1] Reexportar `apolloMcpPlugin` e tipos do plugin em `src/index.ts` mantendo `schemaToMcp`/tipos existentes byte a byte (data-model.md § 4; adição puramente retrocompatível). Depende de T008

**Checkpoint**: US1 funcional e testável isoladamente — cliente MCP descobre/executa tools do schema Apollo com paridade 1:1.

---

## Fase 4: História de Usuário 2 — Ciclo de vida sem vazamento (Prioridade: P2)

**Objetivo**: Participação correta no ciclo de vida do Apollo: shutdown libera tudo, restarts são idênticos, falhas de startup comunicam com erro estruturado (FR-003/FR-004, SC-003).

**Teste independente**: Iniciar/desligar repetidamente o servidor com o plugin (inclusive com schema/options inválidas) verificando liberação de recursos e mensagens estruturadas — sem clientes MCP conectados.

### Testes da História 2 ⚠️ (escrever PRIMEIRO e garantir que FALHEM)

- [X] T010 [P] [US2] Escrever os testes QUE FALHAM em `src/apollo/lifecycle.spec.ts`: (a) após shutdown, todos os recursos do listener liberados (porta reutilizável imediatamente; sem handles pendentes); (b) `drainServer`/`serverWillStop` idempotentes — chamados repetidamente não lançam (data-model.md § 2/§ 3); (c) reinicialização com o mesmo schema produz descoberta idêntica, sem duplicação (SC-003 parcial); (d) `schemaToMcp` rejeitando schema inválido propagado em `serverWillStart` → falha estruturada canônica sem vazamento de internals ao cliente (FR-004/SC-004); (e) duas instâncias da fábrica mantêm ciclos isolados, portas distintas

### Implementação da História 2

- [X] T011 [US2] Concluir handlers de shutdown e propagação de erros: `drainServer` fecha conexões ativas do listener; `serverWillStop` encerra o `http.Server` definitivamente; limpeza do registro de recursos abertos em data-model.md § 3; validação de opções/schema rejeitando a promise de `serverWillStart` (startup não-opaco ao mantenedor, sem segredos no log). Citar contracts/apollo-plugin.md G4/G5. Depende de T007/T008 e testes T010

**Checkpoint**: US2 completa — ciclo de vida limpo em restarts sucessivos; erros estruturados reproduzíveis.

---

## Fase 5: História de Usuário 3 — Opt-in, zero breaking change (Prioridade: P3)

**Objetivo**: Provar por teste que consumidores sem Apollo não observam nada novo (FR-005, US3 cenários 1–2).

**Teste independente**: Suíte existente roda inalterada; verificação de ausência de efeitos colaterais sem ativar a integração.

### Testes da História 3 ⚠️ (escrever PRIMEIRO e garantir que FALHEM)

- [X] T012 [P] [US3] Escrever os testes QUE FALHAM em `src/apollo/optin.spec.ts`: (a) importar `src/index.ts` não abre porta nem cria listener; (b) guard estático varrendo `src/**/*.ts` garante que nenhum arquivo importa `@apollo/server` (regex no conteúdo dos arquivos — pesquisa D2 como regra verificável); (c) a superfície pública existente (`schemaToMcp`, tipos) permanece exportada com assinatura inalterada

### Verificação da História 3

- [X] T013 [US3] Corrigir qualquer regressão revelada por `src/apollo/optin.spec.ts` (T012) nos módulos existentes (`src/schema-to-mcp.ts`, `src/errors.ts`, `src/index.ts`) e rodar a suíte completa sem alterações (`npm test`): todos os testes pré-existentes verdes com cobertura global ≥95% mantida (SC-005 parcial). Depende de T012

**Checkpoint**: US3 completa — adoção segura comprovada; nenhuma dependência Apollo obrigatória.

---

## Fase 6: Refinamento & Preocupações Transversais

**Propósito**: Exemplo executável, documentação sincronizada e validação ponta a ponta (FR-007).

- [X] T014 [P] Criar o exemplo executável em `examples/apollo-server/server.ts` e `examples/apollo-server/client.ts` reproduzindo os Passos 1–3 do quickstart.md (ApolloServer v6 + `apolloMcpPlugin` na porta dedicada; cliente MCP via transporte streamable verificando descoberta); README do exemplo com instruções conforme SC-002 — verificado ponta a ponta: servidor GraphQL (4000) + listener MCP (3001) sobem juntos, cliente sai com código 0 após as três verificações
- [X] T015 [P] Estender `tsconfig.examples.json` para incluir `examples/apollo-server` (padrão existente: rootDir `"."`, outDir `dist-examples`) e adicionar scripts `example:apollo` / `example:apollo:client` no `package.json`; confirmar compilação do exemplo verde. Depende de T014 — o `include` do tsconfig já cobria `examples/**/*` (nenhum alargamento necessário); a extensão real foi o pin de identidade de tipos do `graphql` via `paths` (adaptação #5)
- [X] T016 Atualizar `README.md` (seção nova sobre a integração Apollo com as opções `port`/`serverName`/`serverVersion`) e `AGENTS.md` (anotação da nova superfície e da relação com features 002/003) — sincronização exigida pela política do repositório (FR-007, premissa final do spec). Feito: seção "Apollo Server (opt-in plugin)" em README.md + espelho pt-BR (tabela de exemplos, scripts e Stack sincronizados); AGENTS.md ganhou as seções "Apollo integration (feature 004)" e "Examples gotchas"; nota E2 (hot reload) documentada em ambos os READMEs; incidente colateral corrigido: `examples/quickstart-stdio/README.md` apontava para o script inexistente `example:stdio` → `example`
- [X] T017 Executar o roteiro completo de quickstart.md (Passos 1–5), incluindo os critérios de saída: `grep -r "@apollo/server" src/` vazio; cobertura global ≥95%; suíte completa verde. Depende de todas as anteriores — Evidências: Passo 1/2 via `examples/apollo-server` end-to-end (servidor GraphQL+MCP sobem juntos; cliente sai código 0 com paridade 1:1 + chamada real + envelope canônico); Passo 3 verificado contra Apollo REAL (SIGINT → `server.stop()` liberou ambas as portas em ~1s, sem handles pendentes) + lifecycle.spec (idempotência/restart/erros estruturados); Passo 4 via optin.spec (barrel não abre porta; guard estático D2); Passo 5 via options.spec (`port: -1` síncrono) + lifecycle.spec (schema inválido → SCHEMA_ERROR). Critério de saída: `npx tsc --noEmit` OK; suíte 147/147 verde com cobertura 99.39% est / 97.2% branches / 100% funcs / 100% linhas; zero imports reais de `@apollo/server` em `src/` (`grep -rnE "(from|require\()[[:space:]]*['\"]@apollo/server" src/` sem saída — só menções documentais em comentários). Correções no próprio quickstart: F1 (import raiz do `@modelcontextprotocol/client`, subcaminho `/streamableHttp` não existe na família 2.x) e critério de saída reescrito para um grep que discrimina imports de comentários

**Checkpoint Final**: Recurso pronto para merge — TDD evidence, docs sincronizadas e quickstart validado.

---

## Dependências & Ordem de Execução

### Dependências entre Fases

- **Fase 1 (Setup)**: sem dependências — começa imediatamente
- **Fase 2 (Fundacional)**: depende da Fase 1 — BLOQUEIA todas as histórias
- **Fase 3–5 (Histórias)**: US1 e US2 dependem da Fase 2; US3 pode iniciar em paralelo após a Fase 2 (arquivos próprios); dentro de cada história, testes (T006/T010/T012) antes das implementações correspondentes

### Estratégia MVP Primeiro (Somente US1)

1. Fase 1 → Fase 2 concluídas
2. T006 (vermelho) → T007 → T008 → T009 (verde, refatorar mantendo verde)
3. **PARE E VALIDE**: cliente MCP descobre/executa tools via integração Apollo com paridade 1:1
4. Depois: US2 (ciclo de vida), US3 (opt-in) — ordenadas por prioridade ou em paralelo onde indicado

### Exemplos de Execução Paralela

- **Após a Fase 2**: T006 [US1], T010 [US2] e T012 [US3] (três arquivos de teste distintos, sem dependências entre si) podem ser escritos em paralelo
- **Dentro da US1**: T007 (listener.ts) é independente de T008 (plugin.ts) — T007 e os testes de options da Fase 2 não colidem
- **Na fase final**: T014 (arquivos do exemplo) roda paralela a qualquer tarefa de docs que não toque nos mesmos arquivos

## Notas

- Tarefas [P] = arquivos diferentes, sem dependências incompletas
- Cada história é completável e testável isoladamente; os testes DEVEM falhar antes da implementação (TDD — Princípio III)
- `src/` nunca importa `@apollo/server` em nenhuma tarefa de implementação (regra verificável por T012b e pelo critério de saída do quickstart)
- Nenhum novo code em `ERROR_CODES`; envelope canônico existente é a única disciplina de erros client-facing
- Commit após cada tarefa ou grupo lógico

### Adaptações verificadas durante a implementação (transparência — não são silenciosas)

1. **D7 nível 2 → exemplos**: o plano previa `src/apollo/apollo-integration.spec.ts` dentro do jest
   com `@apollo/server` v6 real. Verificado empiricamente: o harness jest 30 (CJS/ts-jest) não
   consegue `require()` deps ESM-only sem `--experimental-vm-modules`, e a flag global quebra DUAS
   suítes existentes do repositório (medido: 116 vs 145 testes). A prova de integração real foi
   relocateada para `examples/apollo-server/` (T014/T015), onde o Node puro executa `require(esm)`
   nativamente; a cobertura unitária/contratuais segue nos specs jest sem Apollo.
2. **Guard estático (T012b) — escopo**: a restrição "nada em src/ importa @apollo/server" vale para
   os arquivos de IMPLEMENTAÇÃO (`src/**/*.ts` não-spec). A própria tasks.md (linha 25) já admite
   `@apollo/server` em testes/exemplos; o guard varre só non-specs e falha se qualquer módulo de
   produção importar o pacote em qualquer formato (valor ou tipo).
3. **`drainServer` assíncrono**: os tipos reais do Apollo v6 (`GraphQLServerListener`) declaram
   `drainServer(): Promise<void>`; contratos/data-model alinhados na mesma sessão (assinatura real,
   semântica inalterada).
4. **Leitura do package.json em layouts compilados (bug revelado pelos exemplos)**: o salto fixo
   `path.join(__dirname, '..', '..', 'package.json')` em `src/apollo/options.ts` só funcionava nos
   layouts jest (`src/apollo/`) e build principal (`dist/apollo/`); no layout dos exemplos
   (`dist-examples/src/apollo/`, rootDir `"."`) o caminho errado estoura ENOENT — e como o barrel
   `src/index.ts` reexporta `./apollo/*` eagerly, TODOS os exemplos (express-http, stdio) travavam
   no require. Corrigido com busca ascendente limitada (`readPackageVersion()`, MAX_DEPTH 6) + dois
   testes de regressão em `options.spec.ts` (vermelho antes da correção). Incidente colateral da
   mesma varredura: `examples/quickstart-stdio/README.md` mandava rodar `npm run example:stdio`,
   script que não existe — corrigido para `npm run example` (script real).
5. **Identidade dos tipos `graphql` nos exemplos**: o graphql@17 publica duas árvores de declaração
   idênticas (`index.d.ts` / `index.d.mts`); o TypeScript 6 resolve o import bare `'graphql'` de
   formas diferentes conforme o formato do importador (fontes CJS ⇒ `.d.ts`; grafo ESM do
   `@apollo/server` ⇒ `.d.mts`) — dois tipos nominais "não relacionados" para o mesmo nome,
   produzindo TS2719/TS2322 na compilação dos exemplos. Resolvido com pin via `paths` em
   `tsconfig.examples.json` (`"graphql": ["node_modules/graphql/index.d.mts"]`) — apenas em tempo de
   compilação; o runtime continua resolvendo pelas condições do package.json. O build principal
   (`tsconfig.json`) não foi tocado: compila só `src/`, nunca encontra Apollo e permanece verde
   sem o pin.
