# Plano de Implementação: Contexto de Requisição no apolloMcpPlugin

**Branch**: `005-apollo-plugin-context` | **Data**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

## Resumo

Adicionar à fábrica `apolloMcpPlugin` um item opcional `context`: uma função que recebe a requisição
HTTP recebida no endpoint `/mcp` e devolve um valor de contexto (síncrono ou assíncrono), computado
**uma vez por requisição** e disponível como contexto GraphQL para todos os resolvers executados
durante o processamento dessa requisição — ferramentas e leituras de resources incluídas —, com a
semântica do `context` do `expressMiddleware` (referência resolvida no spec: Q1=A, Q2=A).

Abordagem técnica resultante da pesquisa (ver [research.md](./research.md)): o listener do plugin já
cria transporte + `McpServer` **novos por request** (`src/apollo/listener.ts`), logo o valor calculado
pode ser capturado em closure e injetado via uma opção opcional `contextValue` em
`SchemaToMcpOptions`, repassada às chamadas `graphql({ …, contextValue })` já existentes nos módulos
de registro (tools/resources). Nenhuma nova dependência; nenhuma mudança de nome público.

## Contexto Técnico

**Linguagem/Versão**: TypeScript (strict), Node.js CommonJS (`"type": "commonjs"`), runtime local
Node 22+ (testado em v26.x no ambiente de dev); alvo mínimo alinhado às dependências atuais.

**Dependências principais**: `@modelcontextprotocol/server`/`-node`/`-client` ^2.6.0, `graphql`
^17.1.0, `zod` ^4.6.7 — **nenhuma nova dependência nesta feature** (constituição IV).

**Armazenamento**: N/A — estado por requisição apenas em memória (closure do listener), nada
persistido; nenhum segredo gravado ou logado.

**Testes**: Jest 30 + ts-jest, testes colocados ao lado dos módulos em `src/**\/*.spec.ts`
(descoberta por `testRegex`; threshold global de cobertura ≥95%). TDD obrigatório (constituição III).

**Plataforma de destino**: qualquer servidor Node.js com suporte a `require(esm)` (ex.: exemplos
Apollo rodam Node nativo); pacote é CommonJS puro.

**Tipo de projeto**: biblioteca (bridge GraphQL→MCP publicado via npm).

**Metas de desempenho**: o custo adicionado por requisição é exatamente **uma chamada da factory
`context`** (com um `await` adicional quando assíncrona); nenhuma alocação extra além do valor retornado;
sem degradação mensurável em relação ao listener atual sob concorrência.

**Restrições**: erros estruturados sem vazamento de internals/contexto ao cliente (constituição II e
regra de segredos); nomes públicos estáveis — mudança aditiva, não MAJOR; `src/` nunca importa
`@apollo/server` (guard estático em `src/apollo/optin.spec.ts`).

**Escala/escopo**: biblioteca usada por aplicações Apollo Server; o contexto é computado por
requisição HTTP (model stateless do listener) — sem estado entre requests.

## Verificação da Constituição

*PORTÃO (GATE): reavaliado após a Fase 1 — resultado no rodapé.*

| Princípio/Regra | Avaliação | Evidência |
|-----------------|-----------|-----------|
| I. Schema como fonte de verdade | ✅ | O `context` não cria nem altera ferramenta/resource: o mapeamento schema→MCP (G2 da feature 004) é reutilizado integralmente via `schemaToMcp`; contexto é um canal transversal, não um artefato derivado fora do schema. |
| II. Conformidade MCP / erros seguros | ✅ | Entradas seguem validando como hoje (zod por SDL); factory falha → envelope canônico `EXECUTION_ERROR` com mensagem fixa; conteúdo de contexto nunca vai a log nem ao cliente (D5 do research). Enums fechados preservados — nenhum code novo. |
| III. TDD non-negotiable | ✅ | tasks.md (Fase 2) deve sequenciar teste-antes-da-implementação por módulo; novos módulos/casos nascem com seus `.spec.ts`; threshold ≥95% coberto por testes desde o início. |
| IV. Simplicidade e dependências mínimas (YAGNI) | ✅ | Zero novas dependências; uma opção opcional + um campo opcional interno de threading (`contextValue`); alternativa heavier (AsyncLocalStorage) rejeitada no research D1. |
| Regras de idioma | ✅ | Artefatos narrativos em pt-BR; identificadores/código em inglês; labels técnicos `FR-0xx`/`SC-0xx` padronizados. |
| Restrições adicionais (CommonJS, segredos, nomes estáveis) | ✅ | CommonJS mantido; contexto pode conter tokens → regra "nunca logar/expor" reforçada em D5; superfícies públicas só ganham itens aditivos (`context`, tipos exportados). |

**Gates**: sem violações — a tabela "Rastreamento de Complexidade" fica vazia (ver seção própria).
Observação registrada (não é violação): a premissa do spec diz que o uso autônomo de `schemaToMcp()`
permanece inalterado; a decisão D1 adiciona ao tipo público um campo **opcional** cujo comportamento
padrão (ausente) é idêntico ao atual — a garantia comportamental da premissa se mantém; fica
documentado no research como tensão resolvida.

## Estrutura do Projeto

### Documentação (este recurso)

```text
specs/005-apollo-plugin-context/
├── plan.md              # Este arquivo
├── research.md          # Fase 0 — decisões D1..D6
├── data-model.md        # Fase 1 — modelos/validações/transições
├── quickstart.md        # Fase 1 — guia de validação
├── contracts/           # Fase 1 — contrato normativo do recurso
│   ├── README.md
│   └── plugin-context.md
└── tasks.md             # Fase 2 (comando /speckit.tasks — NÃO criado aqui)
```

### Código-Fonte (raiz do repositório)

Estrutura existente preservada; **nenhum diretório novo** na primeira versão deste recurso:

```text
src/
├── index.ts                      # barrel: +export tipo ApolloMcpContextFactory (aditivo)
├── schema-to-mcp.ts              # SchemaToMcpOptions: +contextValue?: unknown (opcional, default undefined)
├── apollo/
│   ├── options.ts                # ApolloMcpPluginOptions: +context?; validação síncrona campo 'context'
│   ├── listener.ts               # handleRequest: computa contexto 1x/request (await factory), injeta em schemaToMcp
│   └── plugin.ts                 # repassa resolved.context ao listener (sem outra mudança)
├── registration/
│   ├── tools.ts                  # RegisterOperationToolsOptions: +contextValue?; graphql({…, contextValue})
│   └── resources.ts              # idem para leitura/enumeração de resources
└── apollo/*.spec.ts (+registration/*.spec.ts, schema-to-mcp.spec.ts)
                                # testes novos/estendidos — TDD

examples/apollo-server/          # devOnly: demo opcional de context (tarefa na Fase 2)
```

**Decisão de estrutura**: sem reorganização — mudanças cirúrgicas nos arquivos que já concentram cada
responsabilidade (validação de options, transporte per-request, registro de tools/resources),
seguindo o padrão da feature 004. Testes sempre ao lado do código em `src/` (nunca `tests/` — ver
AGENTS.md/Jest gotchas).

## Rastreamento de Complexidade

> Preenchido SOMENTE se houver violações a justificar — **nenhuma**: gates acima todos ✅. A única
> tensão registrada (premissa × campo opcional em `SchemaToMcpOptions`) foi resolvida como decisão de
> design documentada em [research.md](./research.md) D1, sem violar YAGNI ou o contrato público.
