# Contrato Normativo: Compatibilidade de Dependência (graphql >= 16)

**Recurso**: `003-graphql-16-compat` | **Fase 1 do plano**
Escopo deste contrato: o que a biblioteca garante e deve cumprir sobre séries do GraphQL-JS, como
essas garantias são verificadas e como são comunicadas ao consumidor. Não é contrato de API MCP —
o contrato schema→MCP vigente permanece inalterado por esta feature (FR-005).

## 1. Garantia de resolução (FR-001/SC-003)

- **G-C1**: A dependência direta `graphql` publicada declara a faixa `>=16 <18`. Um consumidor que
  tenha GraphQL-JS na série 16.x instala a biblioteca sem conflito de resolução; um consumidor com
  versão fora da faixa recebe falha de resolução do gerenciador citando o range aceito.
- **G-C2**: Não há checagem de versão em runtime, nem ramificação condicional baseada em série no
  caminho principal: o mesmo código binário/código-fonte é usado nas séries declaradas (ver §3).

## 2. Equivalência funcional entre séries (FR-003/SC-001/SC-002)

Para cada série na faixa suportada, sobre um schema de referência idêntico:

- **G-C3**: os nomes de tools/resources, descrições, contratos de entrada (obrigatórios/opcionais via
  zod derivado do SDL) e formatos de resposta/sucesso são 100% iguais ao que a série atual produz.
- **G-C4**: erros estruturados mantêm o mesmo formato e as mesmas regras de não-vazamento (sem stack
  traces, internals ou segredos ao cliente), independentemente da série em uso.
- **G-C5**: a equivalência é demonstrada pela suíte automatizada completa rodando integralmente em cada
  série (100% de aprovação + cobertura ≥95%), não por premissa nem por golden files paralelos (D7 do
  research — um golden dedicado só será adicionado se divergência real for medida).

## 3. Mecanismo de verificação por série (FR-004/SC-001)

- **G-C6**: a matriz CI executa a suíte completa em cada série declarada (`["16","17"]`), com
  substituição controlada da dependência por job (`npm pkg set dependencies.graphql`), fresh install
  sem lockfile herdado, `npx tsc --noEmit && npm test`. Cada job é uma execução isolada — nenhum job
  herda estado de outro.
- **G-C7**: o devDependency `@apollo/server` só permanece na série atual (peer pin `graphql ^17.1.0`;
  a suíte nunca importa essa dependência — guard estático em `src/apollo/optin.spec.ts` garante que a
  remoção não afeta nenhum teste). Examples ficam restritos à série atual por limitação documentada de
  toolchain (pin `.d.mts`; D8 do research).

## 4. Declaração e comunicação (FR-002/FR-007/SC-004)

- **G-C8**: os metadados públicos do pacote (`package.json` publicado + locks de exemplo) comunicam a
  faixa `>=16 <18`; a documentação pública declara a faixa, a versão mínima e as séries efetivamente
  validadas (lista fechada — nunca "deve funcionar em qualquer 16+").
- **G-C9**: sempre que a faixa mudar (nova série validada ou removida), docs públicos e metadados são
  atualizados no mesmo PR/feature (regra doc-sync vigente; FR-007).

## 5. Sinalização de fora-da-faixa (FR-006)

- **G-C10 (emenda pós-impl., medição T013/quickstart V5)**: o sinal para séries <16 é **documental** —
  os metadados públicos e os README declaram a faixa de forma inequívoca e nenhuma afirmação sugere
  suporte anterior à mínima. A instalação com `graphql` <16 na raiz do consumidor **não falha** no npm
  (medido em npm 11.20.0, tanto com `dependencies.graphql` quanto numa variante experimental com
  `peerDependencies.graphql: ">=16 <18"` — exit 0, sem ERESOLVE e sem warning): o resolvedor não
  levanta conflito para graphql do mesmo nome e pode montar uma segunda cópia aninhada do graphql sob
  o pacote instalado — configuração fora da faixa, sem garantia de contrato. Não há erro interno opaco
  da biblioteca (não existe runtime check — G-C2/D5); FR-006 é satisfeito pela sua ramificação
  "documentação pública", reforçada nos README(s) e no quickstart V5. Consumidores fora da faixa devem
  alinhar o próprio `graphql` antes de instalar.

## 6. Não-regressão para a série atual (FR-005/SC-005)

- **G-C11**: consumidores hoje em GraphQL-JS 17.x não experimentam nenhuma mudança não anunciada: os
  patches desta feature (leitura dual de default, explicitação de genéricos, fixtures/spies de teste)
  preservam comportamento idêntico na série atual — demonstrado pela suíte completa verde em v17 com
  os mesmos arquivos-fonte que rodam em v16.
- **G-C12**: nenhum nome público (tools/resources), campo de opção ou envelope de erro é renomeado,
  removido ou re-semantizado por esta feature; qualquer necessidade futura nesse sentido segue o
  processo MAJOR vigente do projeto.

## Rastreabilidade

| Regra | Requisito da spec | Evidência já produzida |
|-------|-------------------|------------------------|
| G-C1..G-C2 | FR-001, FR-006 | spike @16 (install verde) + decisão D3/D5 do research |
| G-C3..G-C5 | FR-003, SC-001/SC-002 | spikes @16 e @17: 166/166 verdes em ambos; contratos pinados pelos specs existentes |
| G-C6..G-C7 | FR-004 | workflow `test-matrix.yml` (Fase 2) reproduzindo o mecanismo dos spikes |
| G-C8..G-C9 | FR-002, FR-007 | edits em package.json + README(s)/AGENTS (Fase 2) |
| G-C10 | FR-006 | verificação no quickstart (instalação forçada <16 → ERESOLVE legível) |
| G-C11..G-C12 | FR-005, SC-005 | spike de não-regressão @17 nesta fase do plano + regra de estabilidade já vigente |
