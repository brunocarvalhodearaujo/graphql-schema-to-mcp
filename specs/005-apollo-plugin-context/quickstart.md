# Quickstart de validação: contexto de requisição no apolloMcpPlugin

**Recurso**: `005-apollo-plugin-context` | **Data**: 2026-12-24

Guia para validar a feature ponta-a-ponta após a implementação. Não contém código de implementação —
apenas pré-requisitos, comandos e resultados esperados (detalhes normativos em
[contracts/plugin-context.md](./contracts/plugin-context.md) e [data-model.md](./data-model.md)).

## Pré-requisitos

- Node.js 22+ (ambiente atual: v26.x) e npm; repositório raiz `graphql-to-mcp` clonado.
- Dependências instaladas (`npm install`) — nenhuma nova dependência foi adicionada por esta feature.
- Sem segredos configurados para validar o recurso em si; o cenário V4 usa valores de teste óbvios
  (ex.: `x-token: segredo-de-teste`), nunca credenciais reais.

## Comandos

```bash
# Suíte completa (obrigatória antes de qualquer merge — threshold global ≥95%)
npm test

# Recortes rápidos por área afetada
npx jest src/apollo/options.spec.ts        # validação da opção context (FR-004 / G-C4)
npx jest src/apollo                        # listener + plugin: computação por request, isolamento (G-C1/G-C2)
npx jest src/registration                  # tools/resources injetando contextValue (FR-002/FR-003)
npx jest -t "contexto"                     # todos os testes nomeados com a feature

# Typecheck das duas árvores
npx tsc --noEmit
npx tsc -p tsconfig.examples.json --noEmit
```

## Cenários de validação (mapeados aos Success Criteria)

### V1 — Contexto disponível às ferramentas derivadas (SC-001)

**Como exercitar**: suite `src/apollo/` com um schema cujo resolver leia o contexto e retorne um campo
derivado dos cabeçalhos da requisição; cliente MCP (`@modelcontextprotocol/client` + transporte
streamable, padrão dos specs existentes) chama a ferramenta sobre POST `/mcp`.

**Esperado**: 100% das chamadas com `context` declarado obtêm o valor computado no resolver — sem
nenhum encanamento extra do integrador.

### V2 — Retrocompatibilidade total (SC-002)

**Como exercitar**: `npm test` completo sobre a base atual + exemplos (`examples/apollo-server`).

**Esperado**: zero mudanças de comportamento; todos os testes pré-existentes passam sem modificação
(exemplo: nenhum resolver recebe contexto "fantasma" quando a opção é omitida).

### V3 — Rejeição fail-fast e canônica (SC-003)

**Como exercitar**: `npx jest src/apollo/options.spec.ts` com casos `context: 'não-função'`,
`context: {}`, `context: 42`.

**Esperado**: exceção lançada no instante da fábrica, envelope canônico apontando `field=context`,
porta fechada (nenhum efeito de rede antes do erro).

### V4 — Zero vazamento de contexto (SC-004)

**Como exercitar**: factory que retorna/lança contendo texto sensível marcante; spy em stdout/stderr
e inspeção da resposta visível ao cliente após tool call e resource read.

**Esperado**: 0 ocorrências do texto sensível em logs nem em mensagens do cliente; erros chegam como
envelope estruturado genérico/fixo.

### V5 — Concorrência sem cruzamento (SC-005)

**Como exercitar**: N requisições paralelas a POST `/mcp` com cabeçalhos distintos (`x-token: A…N`),
cada resolver ecoando o token recebido; asserção por resposta.

**Esperado**: cada requisição vê exclusivamente seu próprio contexto — nenhuma mistura/interferência.

### V6 — Resources herdam o mesmo contexto (FR-003)

**Como exercitar**: schema com query de coleção heurística e leitura por id cujos resolvers leiam
contexto; cliente MCP lista/lê o resource template.

**Esperado**: mesma semântica de G-C1 — valor computado uma vez por requisição disponível também na
execução dos resources.

### V7 — Exemplo Apollo com contexto (integração real, devOnly)

**Como exercitar**: `examples/apollo-server` estendido nesta feature passa a registrar o plugin com
uma factory de contexto; rodar `node examples/apollo-server/server.ts` (ou o comando que o exemplo
expor) e chamar uma ferramenta via `examples/apollo-server/client.ts` enviando um header personalizado.

**Esperado**: saída do resolver reflete o header enviado, confirmando a paridade com o contrato do
`expressMiddleware` em um servidor Apollo real — sem import de `@apollo/server` em `src/`.

## Critério de saída da validação

- Todos os V1–V7 verdes; `npm test` com cobertura ≥95% mantida.
- Guard estático `src/apollo/optin.spec.ts` continua verde (nenhum import de `@apollo/server` em `src/`).
- Documentação sincronizada atualizada (`AGENTS.md`/`README.md`) refletindo a nova opção — gate (3) da constituição.
