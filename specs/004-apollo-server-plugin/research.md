# Pesquisa (Fase 0): Integração Apollo Server como plugin

**Recurso**: `004-apollo-server-plugin` | **Data**: 2026-12-24

Todas as incógnitas do Contexto Técnico foram resolvidas nesta fase. Fontes primárias:
documentation oficial do Apollo Server (`plugins.md` e `plugins-event-reference.md`, versão
corrente), registry npm (metadados de `@apollo/server`, `@modelcontextprotocol/node`) e inspeção
do código-fonte público do `apollographql/apollo-server` (`ApolloServer.ts`,
`externalTypes/plugins.ts`). Context7 não indexou `@apollo/server` na data desta pesquisa — as
verificações foram feitas diretamente nas fontes acima.

## D1 — Eventos de ciclo de vida usados pelo plugin

**Decisão**: a fábrica retorna um objeto com **um único evento obrigatório, `serverWillStart`**,
que captura o schema do serviço recebido (`service.schema`, do `GraphQLServerContext`) e retorna
um listener com **`drainServer`** e **`serverWillStop`** para liberação de recursos; nenhum evento
de request lifecycle é implementado.

**Racional**: `serverWillStart` é disparado antes do servidor aceitar requests GraphQL (em
`startStandaloneServer`/`start()`) e seu retorno configura os hooks de shutdown — exatamente o
ponto único onde schema + recursos + limpeza se encontram, cobrindo FR-002/FR-003. A documentação
confirma que `drainServer` (para de aceitar conexões) e `serverWillStop` (limpeza final após
drain) são os hooks canônicos de shutdown; handlers sem argumentos. `schemaDidLoadOrUpdate` foi
avaliado e **rejeitado como mecanismo primário**: é síncrono, disparado a cada load/update e sua
ordenação em relação ao startup não é garantida para plugins que ainda não retornaram listeners —
add valor apenas para hot reload, explicitamente fora do escopo mínimo (caso de borda da spec).

**Alternativas consideradas**:
- `requestDidStart` + interceptação de requests MCP dentro do pipeline GraphQL — rejeitada: o
  tráfego MCP não é um operation GraphQL; acoplaria o transporte MCP ao ciclo de request do Apollo
  sem benefício (viola YAGNI e a separação já demonstrada em `examples/express-http`).
- Construir recursos no construtor da fábrica (antes do Apollo existir) — rejeitado: schema ainda
  não está disponível nesse ponto e falharias prematuramente contra integrações serverless.

## D2 — Acoplamento zero com `@apollo/server` em runtime

**Decisão**: `src/apollo/**` **não importa `@apollo/server` em nenhum formato** (nem valor, nem
tipo). O plugin é um objeto plano estruturalmente compatível com `ApolloServerPlugin`; os tipos
locais (`ApolloPluginOptions`, forma do listener) são definidos no próprio pacote. `@apollo/server`
entra **apenas como devDependency** para testes de integração e exemplos.

**Racional**: o Apollo aceita qualquer objeto que implemente a forma dos hooks (tipado via
interface, mas estrutural em runtime). Com isso: (a) FR-005/US3 ficam garantidos por construção —
consumidor sem Apollo não resolve nem carrega nada novo; (b) o Princípio IV (dependências mínimas)
é atendido sem grafos de peer opcional; (c) erros de tipos do consumidor ocorrem apenas se ele
importar os nossos tipos do Apollo-side, o que só acontece quem já tem Apollo.

**Alternativas consideradas**:
- `peerDependencies` + `peerDependenciesMeta.optional` para `@apollo/server` — rejeitada nesta
  iteration: adiciona ruído de resolução npm sem ganho funcional (o plugin funciona sem a
  dependência presente); pode ser revisada se consumidores relatarem DX ruim com tipos.
- Importar só os tipos (`import type { ApolloServerPlugin }`) — rejeitado: mesmo sem custo runtime,
  quebraria a compilação do pacote para quem não tem `@apollo/server` instalado (types locais são
  independentes).

## D3 — Mudanças no grafo de dependências

**Decisão**:
1. **Promover `@modelcontextprotocol/node` de devDependency para dependency** (mantendo `^2.1.3`,
   versão corrente no registry; engines `node >=20`). Fornece `NodeStreamableHTTPServerTransport`,
   já usado em `examples/express-http/server.ts` e necessário em runtime pelo listener do plugin.
2. **Adicionar `@apollo/server` como devDependency** (alvo: `^6.0.1`, latest no registry; peer
   `graphql ^17.1.0`, engines `node >=22.18`) — usado só em testes/exemplos.
3. **Nenhuma nova dependência além dessas duas**; `graphql` permanece `^17.1.0` (sem alteração).

**Racional**: o listener HTTP do plugin precisa do transporte Node em runtime (promoção é papel
claro no fluxo principal — Princípio IV atendido). O alvo Apollo v6 tem peer `graphql ^17.1.0`,
**idêntico** à faixa atual do repositório — não há divergência de resolução a resolver nesta
feature; a relação com a feature 003 (>= 16) fica registrada como nota de compatibilidade: se o
Apollo futuramente mudar sua peer range, a atualização será incrementada à parte.

**Alternativas consideradas**: pin exato — rejeitado (convenção do repo usa caret em todas as
dependências runtime; FR-008 pede faixa que permita correções).

## D4 — Exposição do transporte MCP: listener HTTP dedicado

**Decisão**: o plugin abre um **servidor HTTP dedicado com `node:http` puro** (sem Express) em uma
porta configurável, servindo **Streamable HTTP stateless** no caminho `/mcp` — mesmo padrão de
referência já consolidado no repositório: um `NodeStreamableHTTPServerTransport` novo por request
(`sessionIdGenerator: undefined`, `enableJsonResponse: true`), fechado quando a resposta termina;
um `McpServer` novo por request conectado a esse transporte e populado via `schemaToMcp` (estado
zero entre requests, coerente com a garantia 4 de `contracts/public-api.md` do 001).

**Racional**: o Apollo v6 não expõe API pública para o plugin injetar rotas no próprio servidor
GraphQL (o `serverWillStart` entrega apenas `service.schema`/config), então montar no app Express do
consumidor ou no listener interno do Apollo exigiria acoplamento a internals — exatamente o que as
Premissas da spec vetam. Um listener dedicado é autocontido, testável e independente de integração
(standalone, expressMiddleware, serverless). `node:http` puro evita adicionar Express ao runtime do
pacote (Express permanece devDep apenas por causa dos exemplos existentes).

**Alternativas consideradas**:
- Mount via `expressMiddleware` do Apollo em app do consumidor — rejeitado: exige que o consumidor
  já use Express e expõe internals; incompatível com outras integrações.
- Reaproveitar o mesmo `McpServer`/transporte entre requests (modo com sessão) — rejeitado: o repo
  já documentou e testou o padrão stateless por request como escalação horizontal sem sticky
  sessions; mante-se por consistência (YAGNI).
- InMemoryTransport como forma de exposição — rejeitado: não serve clientes externos.

## D5 — Opções mínimas da fábrica e erros de configuração

**Decisão**: `apolloMcpPlugin(options?)` com options **mínimas e todas opcionais**:
`port` (default: `3001`, respeitando variável de ambiente documentada na Fase 1/quickstart apenas
se útil — decisão final do default fica no contract), `serverName`/`serverVersion` (defaults
razoáveis para o `McpServer` interno) e nada além. Validação: opções com tipo inválido lançam
erro **estruturado no envelope canônico existente** (`createStructuredError`/`formatStructuredError`
de `src/errors.ts`, code `SCHEMA_ERROR` para schema inválido recebido do serviço e uso programático
incorreto — mesmo padrão de lançamento síncrono já documentado em `schema-to-mcp.ts`). **Nenhum
novo código é adicionado ao enum fechado** `ERROR_CODES`: adição seria mudança pública documentada
sem necessidade (regra do próprio `src/errors.ts` + YAGNI). Falha no startup propaga como rejeição
de `serverWillStart` — o Apollo então falha o start de forma não-opaca, atendendo US2/FR-004.

**Racional**: superfície mínima honra FR-006 ("opções mínimas documentadas") e o Princípio IV; o
envelope existente já é a disciplina de erros do projeto (Princípio II), reutilizá-lo evita
divergência entre superfícies.

**Alternativas consideradas**: options obrigatórias — rejeitadas (UX ruim para o caso trivial);
novo error code `PLUGIN_CONFIG` — rejeitado por estabilidade de contrato público sem ganho real;
logger injetado — adiado (YAGNI; console do servidor sem segredos já é suficiente e nenhuma opção
transporta credenciais).

## D6 — Idempotência, duplicidade e ciclo de vida (US2/SC-003)

**Decisão**: cada chamada da fábrica produz um **ciclo de vida independente** (duas instâncias do
plugin = dois listeners em portas distintas; sem estado compartilhado entre elas). Reinicializações
sucessivas do Apollo criam novos ciclos — como o `McpServer` é reconstruído por request a partir de
`schemaToMcp` determinístico, o estado descoberto é necessidamente idêntico entre ciclos (mesmo
schema ⇒ mesmos nomes/registros, garantias 4 e 6 do public-api 001). O registro de recursos abertos
(entidade do data-model) é limpo em `drainServer`→`serverWillStop`; fechamentos são idempotentes
(chamar `close()` duas vezes não lança).

**Racional**: a spec exige "sem duplicação em reinicializações sucessivas" e isolamento entre
plugins concorrentes (casos de borda); o design stateless por request + ciclo dedicado resolve os
dois sem mecanismo extra de deduplicação global.

**Alternativas consideradas**: singleton/global registry de listeners — rejeitado: estado global
compartilhado entre instâncias contraria "cada plugin mantém seu próprio ciclo de vida isolado" e
adiciona superfície de bug em testes paralelos.

## D7 — Estratégia de testes (Princípio III / FR-008)

**Decisão**: dois níveis, ambos TDD (vermelho antes do código):
1. **Unitários/contratuais sem Apollo** (`src/apollo/*.spec.ts` com serviços fake mínimos: objeto
   `{ schema }` para `serverWillStart`, listeners chamados diretamente) — cobrem fábrica, opções,
   erros estruturados e idempotência de close; rodam sem `@apollo/server` instalado (prova
   estrutural de FR-005).
2. **Integração real** (`src/apollo/apollo-integration.spec.ts`, conditionalmente pulado se
   `@apollo/server` não resolver — na prática sempre presente como devDep): `ApolloServer` v6 +
   plugin em porta efêmera, cliente MCP via `StreamableHTTPClientTransport`/transporte client do
   002 (`@modelcontextprotocol/client`) para descoberta (SC-001 paridade 1:1 com `schemaToMcp`
   direto no mesmo schema), startup/shutdown repetido (SC-003) e entrada inválida (SC-004).
   Cobertura ≥95% mantida globalmente.

**Racional**: o repo já domina os padrões de cliente/servidor MCP nos testes do 001/002; a divisão
unit/integração reproduz a hierarquia dos exemplos existentes (`quickstart-stdio` vs
`express-http`) e torna a inexistência de efeitos colaterais (US3) verificável sem Apollo.

**Alternativas consideradas**: apenas testes com Apollo real — rejeitados: acasam FR-005 dentro do
próprio teste e ficam lentos/fracos em CI sem deps; só testes fake — rejeitados: não provam a
interoperabilidade com o ciclo de vida real do Apollo (exigência da US2).
