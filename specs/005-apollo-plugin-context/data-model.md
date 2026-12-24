# Modelo de Dados (Fase 1): Contexto de requisição no apolloMcpPlugin

**Recurso**: `005-apollo-plugin-context` | **Data**: 2026-12-24

## Entidades e superfícies

Nenhuma persistência ou entidade de domínio é introduzida. O "modelo" é o conjunto de superfícies
tipadas afetadas pela opção `context`, mais as invariantes do ciclo de vida por requisição (as demais
superfícies da feature 004 permanecem como documentado lá — este documento só descreve deltas).

### 1. `ApolloMcpContextFactory` — novo tipo público exportado

Definido em `src/apollo/options.ts`, re-exportado pelo barrel (`src/index.ts`):

| Elemento | Descrição |
|---|---|
| Assinatura | `(request: http.IncomingMessage) => unknown \| Promise<unknown>` |
| Argumento | O objeto HTTP **bruto** recebido pelo listener no endpoint `/mcp` (decisão Q2=A / research D3). Metadados úteis: `method`, `url`, `headers`. Nenhum corpo é parseado nem repassado. |
| Retorno | Valor arbitrário (objeto, primitivo) ou Promise do valor — ambas suportadas (research D6/D2). `undefined`/`null` retornados ⇒ equivalem a contexto ausente. |
| Sensibilidade | O retorno pode conter segredos (tokens): nunca é logado nem exposto ao cliente (research D5; constituição II e regra de segredos). |

### 2. `ApolloMcpPluginOptions` — campo opcional `context` (delta da feature 004)

| Campo | Tipo | Default | Papel |
|---|---|---|---|
| `port` | `number` (inteiro > 0 e ≤ 65535) | `3001` | Inalterado. |
| `serverName` | `string` não vazia | `'graphql-schema-to-mcp'` | Inalterado. |
| `serverVersion` | `string` não vazia | versão do pacote | Inalterado. |
| `context` | `ApolloMcpContextFactory` (opcional) | **ausente** (recurso desligado) | Nova opção. Quando presente, a factory é computada uma vez por requisição HTTP em `/mcp` e o resultado vira contexto GraphQL daquela troca (Q1=A / FR-002). |

**Invariantes**:
- Validação síncrona na fábrica: `context !== undefined && typeof context !== 'function'` ⇒ envelope canônico com `field: 'context'`, **antes de qualquer efeito de rede** (FR-004; research D4).
- Nenhum code novo no enum fechado de erros (reutiliza `SCHEMA_ERROR` para a validação, como os demais campos).
- Opção é imutável do ponto de vista do listener: congelada junto com as demais em `ResolvedApolloMcpOptions`.

### 3. `ResolvedApolloMcpOptions` — delta interno

| Campo | Tipo | Papel |
|---|---|---|
| `context` | `ApolloMcpContextFactory \| undefined` | Referência validada à factory (ou `undefined`). Passada pelo plugin ao listener; chamada exclusivamente no caminho de requisição. |

### 4. Threading do valor para a execução GraphQL (`SchemaToMcpOptions.contextValue`)

Novo campo **opcional** em `SchemaToMcpOptions` (superfície pública, aditiva — research D1):

| Campo | Tipo | Default | Papel |
|---|---|---|---|
| `contextValue` | `unknown` (opcional) | `undefined` (= comportamento atual) | Valor entregue ao executor GraphQL como `contextValue`, portanto como 3º argumento de todo field resolver durante a execução. |

Módulos internos que recebem o mesmo campo opcional e repassam a `graphql({ …, contextValue })`:

- `RegisterOperationToolsOptions` (`src/registration/tools.ts`) — ferramentas derivadas de Query/Mutation;
- `RegisterResourcesOptions` (`src/registration/resources.ts`) — leitura estática/template e enumeração (collection list) de resources.

**Invariantes**: omitir o campo em qualquer ponto preserva byte-a-byte o comportamento pré-feature
(SC-002). O schema recebido nunca é mutado para carregar contexto (data-model Regra 2 da feature 001/004).

## Fluxo de dados / transições de estado (ciclo de vida por requisição)

Estado do processamento de uma requisição `POST /mcp` (única máquina de estados afetada; shutdown
permanece idempotente e inalterado — G4/G5 da feature 004):

```text
[recebida] → guardas rota/método (404/405 se fora) → corpo lido+parseado (JSON inválido ⇒ 400 canônico)
  → COMPUTAÇÃO DE CONTEXTO: se options.context presente, `await context(req)` (uma vez — Q1=A);
      sucesso ⇒ [contexto pronto]; falha ⇒ envelope EXECUTION_ERROR fixo (research D2/D5), sem log de conteúdo
  → transporte stateless + McpServer novos criados; schemaToMcp({ schema, mcpServer, contextValue })
  → connect + handleRequest(req, res, parsedBody) → resposta JSON-RPC concluída → transporte fechado
```

- **Isolamento**: cada requisição tem sua própria closure de contexto — concorrentes nunca cruzam valores (SC-005 / research D6). Não há estado compartilhado além da referência imutável à factory.
- **Repetibilidade**: o valor é computado uma única vez por requisição e reutilizado por todas as operações (tools + resources) daquela troca.

## Regras de validação e erros

| Situação | Resultado observável |
|---|---|
| `context` não-função na fábrica | Lançamento síncrono, envelope canônico `SCHEMA_ERROR`, `field: 'context'`; nada abre porta (FR-004). |
| Factory rejeita/lança (sync ou async) | Envelope `EXECUTION_ERROR` com mensagem **fixa e determinística** ao cliente; internals e conteúdo do contexto nunca visíveis nem logados (FR-005 / SC-004). |
| Factory retorna `undefined`/`null` | Equivalente a não ter contexto (`contextValue: undefined` no executor). |
| Resolver usa valor ausente do contexto | Erros seguem o sanitização vigente (mensagens fixas de tools/resources) — nada novo vaza. |
| Opção omitida | Comportamento idêntico ao estado atual em 100% dos caminhos (FR-001 / SC-002). |
