# Pesquisa (Fase 0): Migração `@modelcontextprotocol/sdk` → família MCP 2.x

**Recurso**: `002-mcp-sdk-v2-migration` | **Data**: 2026-12-24

Todas as incógnitas do Contexto Técnico foram resolvidas nesta fase. Fontes primárias:
npm registry (metadados/exports dos pacotes), inspeção direta dos artefatos publicados
(`.d.cts`/`.cjs` dos tarballs 2.6.0) e o guia oficial de migração v1→v2
(`https://ts.sdk.modelcontextprotocol.io/v2/migration/upgrade-to-v2`).

## D1 — Pacotes adotados

**Decisão**: `@modelcontextprotocol/server@^2.6.0` para código de servidor;
`@modelcontextprotocol/client@^2.6.0` para API client-side (testes e exemplos);
sem dependência direta em `@modelcontextprotocol/core` ou demais pacotes da família.

**Racional**: A família 2.x é a linha estável oficial que substitui o pacote único
`@modelcontextprotocol/sdk` v1 (consta expressamente no README do pacote server:
"This is v2 of the MCP TypeScript SDK… It replaces the single `@modelcontextprotocol/sdk`
package from v1"). Q1 da spec (resolvida pelo usuário) fixou o cutover completo: só os
pacotes cuja API é efetivamente usada entram como dependências diretas (YAGNI, Princípio IV);
`core` e transportes específicos de framework chegam transitivamente.

**Alternativas consideradas**:
- Manter `@modelcontextprotocol/sdk` 1.x — rejeitada: contradiz a solicitação do usuário e a FR-001.
- Importar `@modelcontextprotocol/core` diretamente para tipos — rejeitada: os tipos usados
  (`CallToolResult`, `Tool`, etc.) já são reexportados pelos pacotes server/client; importação
  direta só adicionaria dependência sem papel adicional no fluxo principal.

## D2 — Mapeamento de imports (v1 → v2) — normativo para a implementação

Verificado contra os exports reais publicados (`package.json#exports` + `dist/index.d.cts`):

| Origem v1 (`sdk`) | Destino v2 | Símbolos usados neste repo | Verificação |
|---|---|---|---|
| `sdk/server/mcp.js` | `@modelcontextprotocol/server` (entrada raiz) | `McpServer`, `ResourceTemplate`, tipos `ReadResourceCallback`, `ReadResourceTemplateCallback` | export confirmado no `index.d.cts` 2.6.0 |
| `sdk/server/stdio.js` | `@modelcontextprotocol/server/stdio` | `StdioServerTransport` (exemplo stdio) | subpath `./stdio` com entrypoint `require`/`import` presente |
| `sdk/server/streamableHttp.js` (`StreamableHTTPServerTransport`) | `@modelcontextprotocol/node` → `NodeStreamableHTTPServerTransport` | exemplo express-http | guia oficial: "only the class name and import moved: `StreamableHTTPServerTransport` is now `NodeStreamableHTTPServerTransport` from `@modelcontextprotocol/node`, a thin wrapper over `WebStandardStreamableHTTPServerTransport`… exposes the same options" |
| `sdk/client/index.js` | `@modelcontextprotocol/client` (entrada raiz) | `Client` | export confirmado no `index.d.cts` do client 2.6.0 |
| `sdk/client/stdio.js` | `@modelcontextprotocol/client/stdio` | `StdioClientTransport` | símbolo confirmado no `dist/stdio.d.cts` do client |
| `sdk/client/streamableHttp.js` | `@modelcontextprotocol/client` (entrada raiz) | `StreamableHTTPClientTransport` | símbolo confirmado no `index.d.cts` do client |
| `sdk/inMemory.js` | exportado por `@modelcontextprotocol/server` **e** `@modelcontextprotocol/client` | `InMemoryTransport.createLinkedPair()` (testes) | presente nas duas entradas raiz |
| `sdk/types.js` | reexportados pelas entradas raiz de server/client | `CallToolResult`, `Tool` | presentes no `index.d.cts` do server |

**Regra de consistência adotada** (desambiguação do `InMemoryTransport`): cada símbolo é
importado do pacote dono da sua API primária — `McpServer`/`ResourceTemplate`/transportes de
servidor do pacote `server`; `Client` e transportes de cliente do pacote `client`. Para o
`InMemoryTransport` nos testes (que pareiam servidor↔cliente), a importação única vem do
pacote `@modelcontextprotocol/server`, já que todos os arquivos de teste conectam primeiro um
`McpServer`. Sem impacto comportamental — apenas evita imports mistiados do mesmo símbolo.

## D3 — Versão e política de faixa

**Decisão**: intervalo caret `^2.6.0` em `package.json` (dependências diretas) e no
`tsconfig.examples.json`/exemplos que referenciem tipos, seguindo a convenção já vigente do
repositório (`^1.32.3`, `graphql ^17.1.0`, `zod ^4.6.7`).

**Racional**: FR-008 exige faixa que permita correções sem breaking change; 2.6.0 é a versão
estável corrente verificada no registry na data desta pesquisa (17 versões publicadas, linha 2.x).

**Alternativa rejeitada**: pin exato (`2.6.0`) — reduziria atualizações de correção automáticas;
o projeto nunca usou pinning exato para dependências runtime.

## D4 — Compatibilidade CommonJS (restrição da constituição)

**Decisão**: compatível — prosseguir com `"type": "commonjs"` sem alteração do módulo.

**Racional/Evidência**: todos os pacotes 2.x publicam entries duais (`dist/index.cjs` +
`dist/index.d.cts` para `require`, `index.mjs`/`.d.mts` para ESM) e o mapa de exports inclui a
condição `require` em todas as entradas (verificado no registry). O guia oficial não registra
restrição de módulo que afete este cenário.

## D5 — Compatibilidade zod

**Decisão**: nenhuma ação além da verificação na suíte existente.

**Racional**: os pacotes 2.x declaram `zod: ^4.2.0` (server, client e core) e o repositório usa
`zod ^4.6.7`; a API de registro consome `StandardSchemaV1`, interface implementada pelo zod v4
(`src/mapping/type-to-zod.ts` produz schemas zod v4 e será exercised integralmente pelos testes
de contrato existentes — sem mudança esperada no mapeamento).

## D6 — Compatibilidades comportamentais verificadas (impacto nos testes do repo)

O guia oficial lista mudanças de comportamento v1→v2. Cada uma foi avaliada contra as suítes
existentes (`src/*.spec.ts`, `src/registration/*.spec.ts`):

| Mudança v2 (guia oficial) | Impacto neste repositório | Evidência |
|---|---|---|
| Mensagens de registro duplicado mantidas: `Tool X is already registered`, `Resource X is already registered`, `Resource template X is already registered` — base do parser `DUPLICATE_REGISTRATION_MESSAGE` em `src/schema-to-mcp.ts` (T021) | **Nenhuma** — regex continua casando; os testes `REGISTRATION_CONFLICT` seguem como guardas de regressão | Mensagens idênticas encontradas no `dist` 2.6.0 (`mcp-*.cjs`, linhas de verificação na pesquisa) |
| Chamada a tool desconhecida/passiva passa a rejeitar com `ProtocolError(-32602)` em vez de resolver `CallToolResult{isError:true}` | **Nenhuma** — nenhuma suíte exercita tool inexistente/desativada | Busca nas suítes: sem casos `callTool` com nome fora do catálogo |
| `McpServer` instala handlers de capability de forma preeminente e anuncia `listChanged: true` para capabilities declaradas | **Nenhuma asserção dourada** — nenhum teste fixa o resultado de `initialize`/capabilidades/anúncio; listagens continuam retornando as tools registradas | Busca nas suítes por `capabilit|initialize|listChanged`: zero resultados; 16/16 testes da suíte principal verdes no baseline desta pesquisa (2026-12-24) |
| Métodos de listagem do cliente agregam páginas automaticamente sem cursor | **Nenhuma** — os testes usam listagens completas sem paginação manual | Inspeção das suítes: nenhum uso/asserção de `cursor`/`nextCursor` |
| stdio ganha `maxBufferSize` (default 10 MB) | **Nenhuma** — exemplos não produzem mensagens acima do limite | Exemplos enviam payloads pequenos (quickstart) |

**Risco residual aceito**: diferenças sutis de runtime não capturadas por inspeção estática
(ex.: timing de transporte). Mitigação: a validação ponta a ponta dos exemplos e da suíte
completa faz parte do quickstart (Fase 1) e dos gates de merge; qualquer divergência observada
entra no ciclo TDD vermelho-verde-refatorar como correção, sem alterar asserções de contrato.

## D7 — Automação vs. migração manual

**Decisão**: reescrita manual dos imports guiada pelo mapeamento (D2) e validada por compilação
TypeScript + suíte completa.

**Racional**: o guia oficial oferece um codemod (`@modelcontextprotocol/codemod`) com mapa de
imports/símbolos — alternativa legítima — porém: (a) a superfície migrada é pequena e
determinística (3 arquivos em `src/`, 3 testes, 4 exemplos, 2 READMEs); (b) o output do codemod
exigiria revisão humana de qualquer forma; (c) adicionar uma ferramenta dev-dependente cuja
utilidade cessa após um único passo contraria o Princípio IV (YAGNI) sem ganho proporcional. O
mapeamento D2 já cobre todos os símbolos usados no repositório, verificado contra os artefatos
publicados.

**Alternativa considerada e registrada**: `npx @modelcontextprotocol/codemod` — mantida como
plano B caso a reescrita manual revele algum sítio não mapeado (o codemod emite marcadores
`@mcp-codemod-error` justamente para esses casos).

## D8 — Dependência adicional exigida pelos exemplos

**Decisão**: `@modelcontextprotocol/node@^2.1.3` como dependência de desenvolvimento
(`devDependencies`, junto ao Express já existente), usada exclusivamente por
`examples/express-http/server.ts`.

**Racional**: é o pacote oficial que expõe `NodeStreamableHTTPServerTransport` (D2, linha 3) e
é a recomendação do guia para consumidores Node/Express; sem ele, o exemplo HTTP não migra com
paridade de opções. Papel no fluxo principal: único — manter o exemplo executável (FR-006).

**Alternativas rejeitadas**: `WebStandardStreamableHTTPServerTransport` direto (exige adaptação
manual Express↔web-streams, aumento de código no exemplo sem benefício); adapter
`@modelcontextprotocol/express` (troca o modelo do exemplo de transporte para framework —
amplia o diff além da migração).

## D9 — Estado atual verificado (baseline)

- `tsconfig.json` **existe** e já contém `"types": ["jest", "node"]`, `"module": "commonjs"` e
  `skipLibCheck: true` — as alegações de AGENTS.md sobre ausência de tsconfig/tests quebrados
  estão defasadas (baseline desta pesquisa: suíte principal verde, 16/16). A nota de sincronização
  de documentação já está registrada na constituição (v1.2.0) e será resolvida como parte da
  FR-007/tarefas de docs, não nesta spec.
- Referência ao pacote legado em arquivos vivos: `src/` (3), testes (3), `examples/` (4 +
  `examples/README.md`), `README.md`, `README.pt-br.md`, `package.json`, lockfile. Artefatos de
  `specs/001-schema-to-mcp/*` e do corpo da constituição mencionam o sdk como contexto histórico
  e **não serão alterados** (histórico de features anteriores).