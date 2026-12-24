# Plano de Implementação: Compatibilidade com GraphQL-JS >= 16

**Branch**: `003-graphql-16-compat` | **Data**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

> Nota sobre a branch: o hook `before_specify` não está configurado (`.specify/extensions.yml`
> inexistente), então a feature foi criada em checkout da branch atual do repositório (`main`, estado
> limpo além dos artefatos desta pasta). A numeração sequencial `003-` segue o padrão Spec Kit vigente.

## Resumo

Ampliar a dependência direta `graphql` de `^17.1.0` para a faixa `>=16 <18`, garantindo que
consumidores com GraphQL-JS 16.x instalem e usem `schemaToMcp()` sem conflito de resolução, com as
ferramentas/recursos MCP gerados funcionalmente idênticos entre as séries (FR-001..FR-003), a faixa
declarada em metadados + documentação pública (FR-002/FR-007), evidência de equivalência por série na
CI (FR-004/SC-001) e nenhum efeito não anunciado para consumidores hoje na série atual (FR-005).

Abordagem técnica resultante da pesquisa (ver [research.md](./research.md)): a varredura + spikes
provaram que graphql@16 **não** é drop-in para o código atual — existem exatamente 3 classes de
incompatibilidade mensuradas, todas com correção mínima e verificada:

1. leitura dual-versione do default de argumento em `defaultJSValueOf` (forma `{value}` da série 17 ×
   forma legada `defaultValue` da série 16);
2. explicitação dos genéricos `GraphQLField<any, any>` em 3 pontos onde o código usa a forma nua
   exigida pela declaração v16;
3. fixtures de teste com default programático neutralizadas (`defaultValue`) e substituição do padrão
   instável `jest.spyOn` no export `graphql` por mock hoisted neutro de versão (função plain com gancho
   explícito para os testes catastróficos).

Nenhuma nova dependência runtime; nenhuma mudança de nome público. A evidência de não-regressão exige
que o mesmo conjunto de patches mantenha a suíte 100% verde contra graphql@17 (spike dedicado em
execução nesta fase do plano — resultado consolidado no quickstart e nas tasks da Fase 2).

## Contexto Técnico

**Linguagem/Versão**: TypeScript (strict), Node.js CommonJS (`"type": "commonjs"`); alvo de runtime
Node mantido pelo que já é exigido pelas dependências atuais (série 17 requer Node ≥22; a série 16 do
graphql não impõe restrição maior — nenhuma mudança aqui).

**Dependências principais**: `graphql` passa de `^17.1.0` para **`>=16 <18`** (única mudança de
dependência desta feature); `@modelcontextprotocol/*` ^2.x, `zod` ^4 e demais devDeps inalterados.
Nenhuma nova dependência (constituição IV / YAGNI — research D3/D10).

**Armazenamento**: N/A — nenhum estado persistido; nenhum segredo adicionado ou logado.

**Testes**: Jest 30 + ts-jest ao lado dos módulos em `src/**\/*.spec.ts`; threshold global de
cobertura ≥95% preservado em **cada** série (spike @16 mediu 99,2/96,9/100/100). TDD obrigatório
(constituição III): os patches de código-fonte só entram verdes após as variantes de teste existentes
e a matriz por série demonstrarem o comportamento.

**Plataforma de destino**: npm/pacote CommonJS publicado; qualquer ambiente Node com suporte a
`require(esm)` para os exemplos (inalterado).

**Tipo de projeto**: biblioteca (bridge GraphQL→MCP publicado via npm).

**Metas de desempenho**: nenhuma — as mudanças são de tipos/leitura de configuração, sem caminhos
quentes novos; leitura dual de default adiciona no máximo uma propriedade opcional por chamada.

**Restrições**: nomes públicos e contratos estáveis (regra do projeto + FR-005); `src/` continua sem
importar `@apollo/server` (guard estático da feature 004 — a suíte nunca toca essa dependência, o que
permite removê-la no job CI da série 16 sem alterar um único teste); examples ficam na série atual
(research D8: pin de tipos `.d.mts` existe apenas em v17).

**Escala/escopo**: duas séries do graphql-js na matriz de CI (["16","17"]), uma execução por série,
Node 24 — mesma base do `publish.yml` existente.

## Verificação da Constituição

*PORTÃO (GATE): reavaliada após o design da Fase 1 — resultado no rodapé.*

| Princípio/Regra | Avaliação | Evidência |
|-----------------|-----------|-----------|
| I. Schema como fonte de verdade | ✅ | A ampliação de faixa não cria nem altera ferramenta/resource: o mapeamento schema→MCP é reutilizado integralmente; defaults programáticos seguem lendo do AST (`astNode.defaultValue` + `valueFromAST`, idêntico entre séries) — nenhuma semântica derivada fora do schema. |
| II. Conformidade MCP / erros seguros | ✅ | Nenhuma superfície nova de entrada/saída; envelope de erro estruturado e regra "sem stack/segredos ao cliente" permanecem intocadas (e são justamente as pinadas pelos testes neutralizados, que continuam asserting o mesmo formato nas duas séries). |
| III. TDD non-negotiable | ✅ | Plano sequencia: primeiro neutralizar fixtures/spies (teste-antes-da-implementação), depois os patches de código com a suíte inteira como oráculo por série; matriz CI é a prova da equivalência, não premissa. Threshold ≥95% coberto em cada série desde o primeiro commit da feature. |
| IV. Simplicidade e dependências mínimas (YAGNI) | ✅ | Zero novas dependências; correções cirúrgicas de tipos/leitura já medidas nos spikes; runtime version-check rejeitado (D5) — a resolução npm + docs já cumprem FR-006; golden-contract extra adiado por falta de problema medido (D7). |
| Regras de idioma | ⚠️→✅ com registro | Artefatos narrativos desta feature em pt-BR conforme constituição v1.2.0 (que prevalece); divergência com AGENTS.md ("inglês em diante") registrada como decisão D9 para revisão humana do mantenedor — não é violação desta feature, mas sincronização de docs pendente. |
| Restrições adicionais (CommonJS, segredos, nomes estáveis) | ✅ | CommonJS preservado; nenhum segredo tocado; nenhuma mudança incompatível não anunciada (FR-005/SC-005 é exatamente o critério). |

**Gates**: sem violações — tabela "Rastreamento de Complexidade" permanece vazia. Registros não
violadores: (a) divergência de idioma AGENTS.md × constituição (D9); (b) examples intencionalmente
prescritos à série atual por gotcha de toolchain documentado (D8).

## Estrutura do Projeto

### Documentação (este recurso)

```text
specs/003-graphql-16-compat/
├── plan.md              # Este arquivo
├── research.md          # Fase 0 — decisões D1..D10 (spikes medidos)
├── data-model.md        # Fase 1 — faixa suportada / série validada
├── quickstart.md        # Fase 1 — validação ponta-a-ponta
├── contracts/           # Fase 1 — contrato normativo da compatibilidade
│   └── dependency-compat.md
└── tasks.md             # Fase 2 (comando /speckit.tasks — NÃO criado aqui)
```

### Código-Fonte (raiz do repositório)

Estrutura existente preservada; **nenhum diretório ou módulo novo**. Mudanças cirúrgicas nos arquivos
que já concentram cada responsabilidade:

```text
package.json                         # dependencies.graphql: "^17.1.0" → ">=16 <18"
src/mapping/type-to-zod.ts           # defaultJSValueOf: leitura dual-versione do default (E1)
src/registration/tools.ts            # GraphQLField → GraphQLField<any, any> (E2, L44)
src/registration/resources.ts        # idem (E2, L64 e L110)
src/mapping/type-to-zod.spec.ts      # fixtures de default programático neutralizadas (defaultValue)
src/error-propagation.spec.ts        # mock hoisted neutro de versão p/ export `graphql` (E3)
src/registration/resources.spec.ts   # idem (E3)

.github/workflows/test-matrix.yml    # NOVO: matriz por série ["16","17"] (D6)

README.md / README.pt-br.md          # faixa suportada + séries validadas (FR-002/FR-007)
AGENTS.md                            # mesma atualização quando a política de idioma for resolvida (D9)
```

**Decisão de estrutura**: sem reorganização — a feature é uma ampliação de faixa de dependência com
patches localizados, não um redesign. Testes sempre ao lado do código em `src/` (nunca `tests/` —
gotcha documentado no AGENTS.md); workflow CI novo paralelo ao `publish.yml` existente (não tocar o
fluxo de publicação nesta feature).

## Rastreamento de Complexidade

> Preenchido SOMENTE se houver violações a justificar — **nenhuma**: gates acima todos ✅. As duas
> escolhas "não óbvias" (mock hoisted com gancho explícito em vez de spy; ausência de runtime
> version-check) já estão justificadas por medição no [research.md](./research.md) (D4/D5) e não
> constituem complexidade adicional além do mínimo necessário.
