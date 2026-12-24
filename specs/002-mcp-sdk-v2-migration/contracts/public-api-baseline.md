# Contrato: API pública imutável (baseline de equivalência)

**Recurso**: `002-mcp-sdk-v2-migration` | **Data**: 2026-12-24

Este contrato registra, em formato verificável, o que a API pública da biblioteca DEVE
permanecer após a migração (FR-002, FR-003, FR-004; SC-003, SC-005). É a entidade de referência
para o gate de merge: qualquer desvio é regressão bloqueante. A especificação formal completa da
API vive em `specs/001-schema-to-mcp/contracts/public-api.md` (artefato histórico — não alterado);
este documento somente reafirma o que a migração não pode tocar e adiciona os critérios de
verificação desta feature.

## 1. Superfície pública (sem alteração)

- `schemaToMcp(options: { schema: GraphQLSchema; mcpServer: McpServer }): void` — exportado por
  `src/index.ts`. Assinatura, síncronia e tipos de parâmetro inalterados. O tipo `McpServer` passa
  a ser importado do pacote `@modelcontextprotocol/server`, mas permanece **o mesmo tipo público**
  aceito pelo contrato (consumidores instanciam-no com o construtor do pacote adotado).
- Tipos reexportados por `src/index.ts` (ex.: `SchemaToMcpOptions`) — nomes e forma inalterados.

## 2. Identidades expostas via MCP (sem alteração)

- Nomes de tools kebab-case derivados dos campos Query/Mutation, com resolução determinística de
  colisões por sufixo ordinal (`resolveUniqueNames`) — algoritmo intocado; guardas existentes em
  `src/mapping/naming.spec.ts` e nos contratos da feature 001.
- URIs de resources estáticos/templates derivados dos tipos GraphQL (`graphql://types/<tipo>` etc.)
  — inalteradas.
- **Proibido**: renomear, reordenar ou recompor qualquer identidade pública (constituição: nomes
  estáveis = mudança MAJOR se violado).

## 3. Comportamento observável pelo cliente MCP (sem alteração)

- Estrutura de resposta das tools: `CallToolResult` com `content[]` no formato já fixado pelos
  testes existentes (uma entrada textual por caminho, selo/normalização conforme feature 001).
- Envelope canônico de erros em texto único: `[graphql-schema-to-mcp] <CODE>: <mensagem> | <campo>` —
  códigos `INVALID_INPUT`, `EXECUTION_ERROR`, `SCHEMA_ERROR`, `REGISTRATION_CONFLICT` inalterados;
  mensagens sensíveis nunca vazam (regras de segurança do contrato 001/US3).
- Validação estrita de entradas via zod **antes** da execução GraphQL (resolver nunca roda com
  entrada inválida) — guardada por `error-propagation.spec.ts` (V3), que permanece intocado.

## 4. Critérios de verificação desta feature

| Critério | Como verificar | Evidência esperada |
|---|---|---|
| SC-005 (zero mudanças no código do consumidor) | Diff da superfície exportada (`src/index.ts` + `.d.ts` gerado) pré vs pós | Nenhum delta exceto o caminho de import interno de `McpServer` nos `.d.ts` (inevitável e documentado em D2) |
| SC-003 (listagem idêntica) | Quickstart V4: mesma lista de tools/resources capturada com sdk 1.x (baseline pré-migração, commit anterior à mudança) vs pacote 2.x | Conjuntos de nomes/descrições/inputs obrigatórios iguais |
| Regressão comportamental | Suíte completa (`npm test`) + exemplos ponta a ponta (quickstart V3/V5) | 100% verdes, coverage ≥95%, zero asserções removidas (`git diff` dos `*.spec.ts` restrito a imports) |

## 5. Relações com outros contratos

- Mapeamento técnico dos imports que viabilizam a equivalência: [import-mapping.md](./import-mapping.md).
- Validações executáveis passo a passo: [../quickstart.md](../quickstart.md).