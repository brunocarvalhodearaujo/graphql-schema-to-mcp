# Pesquisa Técnica: Compatibilidade com GraphQL-JS >= 16

**Recurso**: `003-graphql-16-compat` | **Fase 0 do plano**

Todas as decisões abaixo foram verificadas empiricamente em spikes executados nesta sessão (cópia
isolada do repositório em diretório temporário, dependência substituída por série específica, suíte
completa + typecheck executados). Nada foi presumido sem medição.

## Contexto do problema

- O repositório hoje pin `graphql: ^17.1.0` (única dependência GraphQL direta; `@apollo/server@6`
  é devDependency e peer-pina `graphql ^17.1.0`).
- Objeto da feature: ampliar suporte para a série 16.x sem regredir nada na série atual (FR-005/SC-005),
  com a faixa declarada em metadados + documentação (FR-002/FR-007) e evidência de equivalência por
  série (FR-004/SC-001).

## D1 —graphql@16 NÃO é drop-in para o código atual: incompatibilidades verificadas

Spike com `graphql@16.15.0` + suíte original: `tsc --noEmit` falhou com **3 classes de erro** e a suíte
jest rodou apenas 28 testes antes de quebrar. Classes encontradas (todas reproduzíveis e corrigíveis):

| # | Erro medido | Causa raiz | Local no código |
|---|------------|------------|-----------------|
| E1 | `TS2353: 'default' does not exist in type 'GraphQLArgumentConfig'` | Em v17 o campo de configuração de argumento default mudou para `default: { value }`; em v16 a forma legada é `defaultValue` (e os dois são aceitos por runtime nas séries) | `src/mapping/type-to-zod.ts`, função `defaultJSValueOf` (~L68) — leitura `value.default.value` só existe na série 17 |
| E2 | `TS2707: Generic type 'GraphQLField<TSource, TContext, TArgs>' requires between 2 and 3 type arguments` | v16 declara `interface GraphQLField<TSource, TContext, TArgs = any>` — **os dois primeiros parâmetros são obrigatórios**; o código usa `GraphQLField` nu (implícito `<any>`) | `src/registration/tools.ts` L44; `src/registration/resources.ts` L64 e L110 |
| E3 | `TypeError: Cannot redefine property: graphql` (em tempo de teste) | Os descritores de propriedade do export `graphql` diferem entre as séries quando vistas pelo runtime do jest (v16: `{enumerable:true, configurable:false}` não escrevível; v17: `{writable:true, enumerable:true, configurable:false}`), logo `jest.spyOn(require('graphql'), 'graphql')` é instável entre versões | `src/error-propagation.spec.ts` (~L123) e `src/registration/resources.spec.ts` (~L390) — único padrão de teste dependente de versão na suíte inteira |

**Correção mínima aplicada no spike (tudo validado):**

1. `defaultJSValueOf`: leitura dual-versione — tenta a forma moderna `value.default.value`
   (`>= 17`) e faz fallback para `value.defaultValue` (a forma legada da série `<= 16`, valor já
   coercado). Semântica idêntica nas duas séries; nenhuma alteração de comportamento público.
2. `GraphQLField` → `GraphQLField<any, any>` nos 3 pontos (explicitação do que v16 exigia; nenhum
   efeito em runtime ou nos tipos consumidos pelo restante do código).
3. Fixtures de teste com default programático: trocar a forma v17-exclusiva `{ type: GraphQLInt,
   default: { value: 3 } }` pela forma neutra `defaultValue: 3`, que é aceita e normalizada
   equivalentemente nas duas séries (o runtime converte para a AST; o caminho `astNode.defaultValue` +
   `valueFromAST` funciona igual em v16 e v17 — confirmado).
4. Estratégia de mock para o export `graphql` nos dois specs que forjam rejeição catastrófica: ver D4.

Resultado do spike corrigido (graphql@16.15.0): `tsc --noEmit` OK; jest **12/12 suítes, 166/166
testes**; cobertura 99,2% statements / 96,89% branches / 100% functions / 100% lines — **todos os
thresholds ≥95% atendidos**.

## D2 — Alcance da varredura de incompatibilidades: só as classes acima existem

- Nenhum outro arquivo de `src/` usa API do graphql-js cuja assinatura mudou entre 16 e 17 (varredura
  dos imports + guia oficial de upgrade v16→v17: `valueFromAST` continua funcionando na série 17,
  marcado deprecado com remoção planejada só na v18 — fora do escopo; os breaking changes listados no
  guia não afetam nenhum uso em `src/`).
- Schemas construídos via SDL (`buildSchema`) são totalmente neutros entre as séries (caminho
  AST-driven); a única superfície que depende da série é o caminho de defaults programáticos (E1).

## D3 — Declaração do intervalo no pacote: dependência direta `>=16 <18` (rejeita peerDependencies)

- **Escolhida**: ampliar o range da dependência direta `graphql` para `>=16 <18` em `package.json`.
  FR-002 pede "campo de compatibilidade de dependência" — isso é literalmente o campo `dependencies`
  publicado; npm resolve/falha com mensagem clara quando o consumidor está fora do range (também é o
  sinal exigido por FR-006, ver D5).
- **Rejeitada**: mover para `peerDependencies`. Motivos: (a) introduz risco de dupla instância/hoisting
  divergente entre a árvore do consumidor e a da biblioteca — `instanceof` e identidade de tipos do
  graphql-js são sensíveis a isso, e FR-003 exige equivalência exata dos contratos gerados; (b) é uma
  mudança maior que o pedido, sem ganho para nenhum requisito; (c) YAGNI: nada no fluxo principal
  precisa do modo peer.
- **Série máxima declarada `<18`**: a v17 é a série atual validada; não há evidência (nem promessa) de
  compatibilidade com v18+ até ser verificada em feature própria — coerente com o caso de borda da
  spec ("nova série major fora do intervalo não é incluída até ser validada").

### Emenda pós-implementação (medição T013, 2026-12-24)

Medição em consumidor descartável com `graphql@^15` na raiz, instalando o tarball da feature (npm
11.20.0): a instalação **termina com sucesso (exit 0)** — sem ERESOLVE e sem warning de peer — tanto
na configuração atual (`dependencies.graphql`) quanto numa variante experimental empacotada com
`peerDependencies.graphql: ">=16 <18"` (experimental em diretório temporário; o repositório foi
restaurado byte-a-byte após o teste). O resolvedor monta uma **cópia aninhada** de graphql na faixa
declarada sob `node_modules/graphql-schema-to-mcp/`, mantendo o graphql <16 da raiz — dupla instância
silenciosa. Conclusões: (i) o mecanismo "falha na resolução" assumido por G-C10/D5 não se realiza
neste npm; (ii) FR-006 é satisfeito pela ramificação **documental** (docs públicos inequívocos),
reforçada em README(s)/quickstart/contratos; (iii) nenhum runtime check foi introduzido (D5
preservado); (iv) a alternativa peer não produz sinal melhor medido — D3 permanece vigente como
registrado acima.

## D4 — Estratégia de mock do export `graphql` nos testes: função plain com gancho explícito (função neutra de versão)

Problema (E3): os dois specs que testam o fallback catastrofado forjam rejeição via `jest.spyOn` no
export `graphql` — padrão que só funciona em uma das séries. Três abordagens medidas na spike:

| Abordagem | Resultado medido | Veredito |
|-----------|------------------|----------|
| A) `jest.doMock('graphql', ...)` + `jest.resetModules()` por teste | Exigiria isolar o módulo em cada teste e recriar o schema — invasivo, toca todos os testes dos dois arquivos, quebra os demais casos | Rejeitada (mais invasiva que a alternativa) |
| B) `jest.mock('graphql', ...)` hoisted com pass-through via `jest.fn((...args) => real(...args))` | **9 falhas novas**: o `resetMocks: true` global remove a implementação do `jest.fn` antes de cada teste, então as chamadas retornam `undefined` ("Cannot read properties of undefined") | Rejeitada — demonstrou exatamente por que mocks persistidos são perigosos neste config |
| C) `jest.mock('graphql', ...)` hoisted devolvendo os exports reais + função plain que delega para a implementação real, com gancho explícito `__forceGraphqlRejection(fn \| null)` acionado só pelo teste catastrófico e limpo em `finally` | 12/12 suítes, 166/166 testes verdes em v16; estratégia não depende de descritores de propriedade (funciona idêntica em qualquer série) e é imune ao `resetMocks` (a função plain nunca é "resetada" para um estado nulo — o hook é module-scoped e redefinido por teste) | **Escolhida** |

Detalhe da escolha C: os demais exports do módulo permanecem 100% reais (`...actual`), então nenhum
outro teste no arquivo é afetado; o gancho é uma extensão mínima e documentada do mock, visível só nos
dois testes que precisam forjar rejeição.

## D5 — Sinalização para versões anteriores à mínima (FR-006): falha de resolução + documentação explícita

- **Escolhida**: nenhum runtime version-check. O range `>=16 <18` em `package.json` já produz, na
  instalação com graphql <16, falha ERESOLVE do npm citando o range exato — um sinal claro e acionável
  ("qual intervalo é aceito" está na própria mensagem). A documentação pública (README/AGENTS) declara
  a faixa e as séries validadas.
- **Rejeitado**: checagem em tempo de carregamento com `process.version`-like compare de versão —
  adiciona caminho de código não coberto por valor real do fluxo principal, é frágil em bundlers/monorepos
  (várias cópias transitivas) e YAGNI: a resolução npm já é o ponto natural de falha compreensível.

## D6 — Mecanismo de execução por série na CI (FR-004/SC-001): matriz com substituição controlada da dependência

- Novo workflow `.github/workflows/test-matrix.yml` (o repositório hoje só tem `publish.yml`, que roda
  `npm ci && npm test` em Node 24 — modelo de base):
  - strategy matrix: `graphql-series: ["16", "17"]` na mesma ação/Node;
  - por job: `npm pkg set dependencies.graphql="^<série>"` → para a série ≠ atual, remover o
    devDependency `@apollo/server` (a suíte **nunca** importa `@apollo/server` — guard estático em
    `src/apollo/optin.spec.ts`; o peer pin dele em `graphql ^17.1.0` causaria ERESOLVE sob graphql@16)
    → `rm package-lock.json && npm install` (fresh, sem lock herdado) → `npx tsc --noEmit && npm test`.
- **Por que não** ambientes separados/lockfiles múltiplos por série: multiplicam arquivos mantidos e
  drift silencioso; a substituição in-place via matriz é mínima, determinística e cobre exatamente o
  requisito (suíte completa por série, thresholds vigentes).

## D7 — Evidência de equivalência cross-series (FR-003/SC-002): a própria suíte como contrato

- A suíte atual já fixa nomes/descrições/contratos de entrada/formatos de resposta e rola integralmente
  em ambas as séries — logo, "100% verdes em cada série" == equivalência comportamental observável dos contratos
  para o schema de referência (o único que existe na suíte). Nenhum arquivo golden adicional é
  necessário nesta feature; se divergências sutis de comportamento aparecerem no futuro, um contrato
  golden dedicado será adicionado como feature/bug fix própria (YAGNI — não criar infra sem problema
  medido hoje).

## D8 — Examples permanecem na série atual (17)

- `tsconfig.examples.json` pin `paths.graphql → node_modules/graphql/index.d.mts`; o arquivo `.d.mts`
  **não existe** em graphql@16 (tarball v16 não tem exports map nem declaração ESM — só `index.d.ts`).
  Refazer esse pin por série seria complexidade sem valor de validação: examples são ilustrativos e não
  fazem parte da evidência FR-004 (a suíte do repositório é o instrumento). A feature 005 já documentou
  os gotchas desse pin; mantê-lo imutável preserva a estabilidade das séries atuais.

## D9 — Idioma dos artefatos: pt-BR, com divergência sinalizada para revisão humana

- A constituição v1.2.0 exige narrativa em pt-BR e prevalece sobre qualquer outra prática em caso de
  conflito; os artefatos das features 004/005 são integralmente pt-BR na prática. AGENTS.md, contudo,
  afirma que a tomada de inglês entrou em vigor — contradição real do repositório. **Decisão**: seguir
  a constituição (pt-BR), e registrar a divergência para o mantenedor decidir a sincronização do
  AGENTS.md/README (regra doc-sync vigente). Este plano não edita documentos de topo por conta própria.

## D10 — Sem novas dependências runtime

- Nenhuma ferramenta adicional é necessária: o spike cobriu tudo com as correções acima + CI matrix.
  Manter zero adições honra YAGNI e minimiza a superfície de manutenção da afirmação de compatibilidade.

## Resumo das incertezas resolvidas

| Incerteza inicial | Estado após pesquisa |
|-------------------|----------------------|
| graphql@16 é drop-in? | **Não** — 3 classes de erro (E1–E3), todas com correção mínima medida |
| v16 e v17 divergem em comportamento runtime além dos tipos? | Não detectado na suíte completa; único ponto funcional é defaults programáticos (neutralizados por fixture neutra + leitura dual) |
| Mock de `graphql` estável entre séries existe? | Sim — estratégia C (função plain + gancho), validada 166/166 |
| Como rodar a suíte por série sem drift? | Matriz CI com substituição controlada da dependência (D6) |
| peerDependencies resolveria melhor o conflito? | Não — rejeitada por risco de dupla instância + YAGNI (D3) |
