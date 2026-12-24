# Pesquisa (Fase 0): Contexto de requisição no apolloMcpPlugin

**Recurso**: `005-apollo-plugin-context` | **Data**: 2026-12-24

Todas as incógnitas do Contexto Técnico foram resolvidas nesta fase. Fontes primárias:
documentação oficial do Apollo Server (`express-middleware.md`, verificado durante o `/speckit.specify`),
o código-fonte atual do repositório (`src/apollo/{options,plugin,listener}.ts`,
`src/schema-to-mcp.ts`, `src/registration/{tools,resources}.ts`) e as decisões já registradas na
feature 004 (research D1–D6, contracts/apollo-plugin.md G1–G6).

## D1 — Como o contexto chega aos resolvers: opção opcional `contextValue` em `SchemaToMcpOptions`

**Decisão**: estender `SchemaToMcpOptions` com um campo **opcional** `contextValue?: unknown`
(default `undefined`, comportamento idêntico ao atual). O listener do plugin computa o valor por
requisição e o repassa em `schemaToMcp({ schema, mcpServer, contextValue })`. Os módulos de registro
(`tools.ts`, `resources.ts`) recebem o mesmo campo opcional nas suas options internas e o injetam na
única API pública já usada para execução: `graphql({ schema, source, variableValues, contextValue })`
— `contextValue` é um parâmetro documentado do executor GraphQL (graphql-js v17), entregue como
3º argumento de todo field resolver.

**Racional**: o listener **já** constrói transporte + `McpServer` novos por request e chama
`schemaToMcp` por request (`listener.ts` linhas 121–135) — logo o valor calculado pode ser capturado
em closure exatamente uma vez por requisição (Q1=A do spec), sem estado compartilhado. Preserva G2 da
feature 004 ("reutilização integral do mapeamento — nenhuma regra própria"): zero duplicação de
registro. Retrocompatibilidade total: quem não passa o campo executa exatamente como hoje.

**Tensão registrada (premissa × superfície pública)**: a premissa do spec diz "uso autônomo de
`schemaToMcp()` permanece inalterado". A decisão mantém a **garantia comportamental** da premissa
(omissão ⇒ idêntico ao atual), mas adiciona um campo opcional ao tipo público `SchemaToMcpOptions`.
Isto é uma mudança aditiva (MINOR no semver — 1.0.2 → 1.1.0), não incompatível, e é o caminho mais
simplic e YAGNI-compatível disponível (alternativas abaixo são mais invasivas). Registrado na tabela
de gates do plan.md como tensão resolvida, não como violação.

**Alternativas consideradas**:
- **AsyncLocalStorage no listener** — rejeitada: o SDK MCP invoca callbacks dentro de fluxos
  assíncronos próprios; ALS adicionaria machinery de propagação para um caso que closure já resolve
  (um McpServer por request). Viola YAGNI e complicaria os testes com ts-jest.
- **Interceptar/mutar resolvers do schema** (`schema.getType(...).getFields()` wraps) — rejeitada:
  viola "o schema recebido não é mutado" (data-model Regra 2 da feature 001/004) e é invasivo.
- **Caminho de registro paralelo dentro do plugin** (não chamar `schemaToMcp`) — rejeitada: duplicaria
  todo o mapeamento schema→MCP, violando G2 e a rastreabilidade do Princípio I.

## D2 — Ponto e momento da computação do contexto no fluxo de requisição

**Decisão**: a factory é chamada **dentro de `handleRequest`**, após os guardas de rota/método
(`POST /mcp` somente) e após a validação do JSON do corpo, e **antes** da criação do transporte e do
`McpServer` daquele request. O resultado é obtido com `await` (cobre valor síncrono e Promise — Q1=A:
uma computação por requisição HTTP). Falhas na factory são convertidas no próprio caminho canônico de
erros do listener (envelope `EXECUTION_ERROR` com mensagem **fixa e determinística**, ex.:
"falha ao computar o contexto da requisição MCP"), sem logar nem expor conteúdo.

**Racional**: esse é o único ponto do fluxo em que (a) a requisição HTTP bruta está disponível, (b) o
corpo já foi validado (evita computar contexto para requests que nem JSON são) e (c) a resposta ainda
não começou — mantendo o mapeamento de erros existente intacto. Uma chamada por request satisfaz
estruturalmente SC-002/SC-004 e a semântica expressMiddleware ("computado por requisição, compartilhado
pelos resolvers durante a execução").

**Alternativas consideradas**:
- Computar no middleware `http.createServer` (antes dos guardas) — rejeitada: calcularia contexto para
  rotas 404/405 que nunca processam GraphQL.
- Recomputar por operação de ferramenta dentro da troca — rejeitada explicitamente pelo usuário (Q1=B).

## D3 — Assinatura pública da factory e do campo `context`

**Decisão**: tipo exportado `ApolloMcpContextFactory` em `src/apollo/options.ts`, re-exportado pelo
barrel (`src/index.ts`), com assinatura estrutural de **um único argumento obrigatório**:
`(request: http.IncomingMessage) => unknown | Promise<unknown>`. O campo na fábrica é
`context?: ApolloMcpContextFactory`; em `ResolvedApolloMcpOptions` fica o valor validado (ou
`undefined`). `http.IncomingMessage`/`ServerResponse` vêm de `node:http` — já importados no listener,
sem dependência externa.

**Por que um argumento e não `(req, res)` como no Express**: a decisão Q2=A do spec fixou "o objeto
HTTP bruto recebido pelo endpoint" (singular). O segundo parâmetro do Express (`res`) não tem papel
nesse fluxo MCP — a resposta JSON-RPC é gerada pelo transporte/SDK, não pela factory; passá-lo seria
superfície pública estável sem consumidor claro (YAGNI + regra de nomes públicos estáveis da
constituição). Quem precisar de metadados lê `request.method/url/headers`.

**Alternativas consideradas**: `(req, res)` por paridade literal — rejeitada pela razão acima; forma
normalizada `{ method, url, headers }` — rejeitada pelo usuário (Q2=A).

## D4 — Validação e ciclo de vida da opção `context`

**Decisão**: validação **síncrona na chamada da fábrica**, dentro de `validateApolloMcpOptions`: se
`context !== undefined && typeof context !== 'function'` → erro canônico com `field: 'context'`
(mesmo envelope/padrão dos campos atuais; nenhum code novo no enum fechado). Valores permitidos:
qualquer função (assinatura validada estruturalmente pelos consumidores via TypeScript); arrow/class/
function são aceitos — rejeição só de não-funções. `ResolvedApolloMcpOptions` permanece congelado com
o campo `context` opcional incluso (padrão idêntico ao atual para os demais campos).

**Racional**: espelha exatamente o comportamento dos campos existentes (fail-fast, sem efeito colateral
antes do erro) e atende FR-004 sem tocar no enum de erros. `undefined`/omissão = recurso desligado
(retrocompatibilidade — FR-001).

**Alternativas consideradas**: validar a assinatura da função em runtime (aridade/retorno) — rejeitada:
TypeScript já cobre o caso legítimo; validação dinâmica adicionaria falsos positivos e superfície de
manutenção sem ganho mensurável.

## D5 — Segurança do conteúdo do contexto (constituição II + regra de segredos)

**Decisão**: o valor retornado pela factory é **tratado como sensível por padrão**: nunca é gravado em
logs (o único log adicionado ao fluxo permanece texto já sanitizado), nunca é incorporado a mensagens
visíveis ao cliente. Como as execuções passam pelos caminhos existentes de sanitização (tools: mensagem
fixa `executionFailureMessage`; resources: `NOT_FOUND_MESSAGE`/`READ_FAILURE_MESSAGE`; listener:
envelope canônico ou mensagem genérica), **nenhum código novo é necessário para o vazamento-zero** —
o design apenas garante que nada do contexto seja impresso/concatenado fora dos executores. Falha da
factory ⇒ envelope `EXECUTION_ERROR` com mensagem fixa (D2). Testes dedicados verificam ausência do
conteúdo em stdout/stderr e no resultado visível ao cliente (SC-004).

**Racional**: tokens de autenticação tipicamente vivem no contexto (padrão expressMiddleware/`MyContext`
da doc Apollo); a regra da constituição exige que sigam o mesmo destino dos demais segredos. Reaproveitar
os sanitizadores existentes mantém o enum fechado e a superfície mínima.

**Alternativas consideradas**: redação/scrubbing defensivo do valor antes de log — rejeitada: scrubbing
de objeto arbitrário é inseguro por construção; a regra correta é "não logar", não "logar com máscara".

## D6 — Concorrência e isolamento entre requisições (SC-005)

**Decisão**: não há estado compartilhado de contexto além da referência à factory (imutável, congelada
nas opções resolvidas). Cada `handleRequest` calcula seu próprio valor em sua closure local e o injeta
apenas no `McpServer`/transporte daquele request — o isolamento é estrutural, não precisa de lock.
Requisições concorrentes com headers diferentes nunca cruzam contextos (testável com N requisições
paralelas). Shutdown (`drain`/`stop`) permanece idempotente e inalterado (G4/G5 da feature 004).

**Racional**: decorre diretamente de D1/D2 (um McpServer por request). Nada a adicionar além do teste
de concorrência que torna a garantia verificável.

**Alternativas consideradas**: pool/memória por sessão — inaplicável e indesejada: o listener é
stateless por design (research D4 da feature 004).

## D7 — Superfície pública, versionamento e documentação

**Decisão**: superfícies **aditivas** apenas: novo campo opcional em `ApolloMcpPluginOptions`, novo tipo
exportado `ApolloMcpContextFactory`, novo campo opcional em `SchemaToMcpOptions` (D1). Nenhum nome
público é renomeado ou removido ⇒ mudança **MINOR** no semver do pacote (1.0.2 → 1.1.0), coerente com a
regra de estabilidade da constituição. Barrel (`src/index.ts`) ganha só o re-export do tipo novo. A
documentação sincronizada (constituição, seção "Documentação sincronizada") será refletida em
`AGENTS.md`/`README.md` durante a implementação — tarefa registrada para a Fase 2 (tasks).

**Racional**: aditividade preserva consumidores existentes (SC-002: zero mudanças de comportamento) e o
histórico do repo mostra o mesmo padrão em 004 ("Superfície ADITIVA e retrocompatível").

**Alternativas consideradas**: não exportar o tipo da factory — rejeitada: consumers TS precisam da
assinatura para tipar `MyContext`-like; manter interno quebraria DX sem ganho.
