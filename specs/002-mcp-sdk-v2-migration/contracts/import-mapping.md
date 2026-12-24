# Contrato: Mapeamento normativo de imports v1 → v2 (este repositório)

**Recurso**: `002-mcp-sdk-v2-migration` | **Data**: 2026-12-24

Contrato técnico derivado de [research.md D2](../research.md) — tabela autoritativa de onde cada
símbolo usado neste repositório passa a ser importado. A implementação (Fase 2/tasks) deve
seguir esta tabela literalmente; qualquer símbolo fora dela exige atualização prévia deste
contrato (com registro na pesquisa), não uma decisão ad-hoc no código.

## 1. Tabela de mapeamento (símbolos efetivamente usados no repo)

| # | Origem v1 | Destino v2 | Símbolos/uso | Arquivos afetados |
|---|---|---|---|---|
| M1 | `@modelcontextprotocol/sdk/server/mcp.js` | `@modelcontextprotocol/server` | `McpServer` (valor), tipos `ReadResourceCallback`, `ReadResourceTemplateCallback` | `src/schema-to-mcp.ts`, `src/registration/tools.ts`, `src/registration/resources.ts`, `src/*.spec.ts`, `examples/quickstart-stdio/server.ts`, `examples/express-http/server.ts`, READMEs |
| M2 | `@modelcontextprotocol/sdk/server/mcp.js` (tipo) | `@modelcontextprotocol/server` | `ResourceTemplate` (valor), usados em `resources.ts` | `src/registration/resources.ts` (+ spec correspondente) |
| M3 | `@modelcontextprotocol/sdk/server/stdio.js` | `@modelcontextprotocol/server/stdio` | `StdioServerTransport` | `examples/quickstart-stdio/server.ts` |
| M4 | `@modelcontextprotocol/sdk/server/streamableHttp.js` | `@modelcontextprotocol/node` | `StreamableHTTPServerTransport` → **`NodeStreamableHTTPServerTransport`** (mesmo construtor/opções; wrapper fino sobre o transporte web-standard — D2/D8) | `examples/express-http/server.ts` |
| M5 | `@modelcontextprotocol/sdk/client/index.js` | `@modelcontextprotocol/client` | `Client` | `src/schema-to-mcp.spec.ts`, `src/error-propagation.spec.ts`, `src/registration/resources.spec.ts`, `examples/*/client.ts` |
| M6 | `@modelcontextprotocol/sdk/client/stdio.js` | `@modelcontextprotocol/client/stdio` | `StdioClientTransport` | `examples/quickstart-stdio/client.ts` |
| M7 | `@modelcontextprotocol/sdk/client/streamableHttp.js` | `@modelcontextprotocol/client` (entrada raiz) | `StreamableHTTPClientTransport` | `examples/express-http/client.ts` |
| M8 | `@modelcontextprotocol/sdk/inMemory.js` | `@modelcontextprotocol/server` | `InMemoryTransport.createLinkedPair()` — importação única do símbolo nos testes (regra D2: pacote dono da API de servidor primária) | `src/schema-to-mcp.spec.ts`, `src/error-propagation.spec.ts`, `src/registration/resources.spec.ts` |
| M9 | `@modelcontextprotocol/sdk/types.js` | `@modelcontextprotocol/server` (tipos reexportados na raiz) | `CallToolResult`, `Tool` e demais tipos de resultado usados nos testes/exemplos | `src/error-propagation.spec.ts`, `examples/*/client.ts` |

## 2. Regras de aplicação

1. **Diff mínimo**: nas camadas `src/` (M1–M2), somente linhas de import mudam; nenhuma lógica,
   nome ou asserção é tocada (contracts/public-api-baseline.md §3). Exceções apenas quando a
   compilação exigir adaptação tipográfica mínima — registradas na tarefa correspondente.
2. **Testes**: `git diff` dos `*.spec.ts` deve mostrar exclusivamente alterações de import;
   qualquer mudança em asserções é tratada como regressão até justificação documentada (D6
   demonstrou que nenhuma é necessária para os casos existentes).
3. **Exemplo HTTP (M4)**: manter a estrutura Express vigente do exemplo; apenas a classe/origem do
   transporte muda, preservando opções e o fluxo `app.use(...)/listen` já presentes. Proibido
   introduzir adapter de framework ou reescrever o handler além do necessário (YAGNI/Princípio IV).
4. **Documentação**: READMEs em ambos os idiomas devem receber exatamente os novos imports das
   tabelas acima nos trechos de exemplo (FR-007); nenhum trecho antigo sobrevive.
5. **Prohibido**: declarar `@modelcontextprotocol/core` como dependência direta; reimportar o
   pacote legado em qualquer camada viva (R1 do data-model).

## 3. Verificação deste contrato

A conformidade é verificada pelos passos V2 (busca de legado = 0), V4 (equivalência de listas) e
V5 (exemplos ponta a ponta) de [../quickstart.md](../quickstart.md), além da compilação
(`npm run build` + `npm run build:example`) como pré-condição de cada fase.