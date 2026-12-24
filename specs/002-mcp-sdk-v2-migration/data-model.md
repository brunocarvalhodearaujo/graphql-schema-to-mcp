# Modelo de Dados (Fase 1): Migração MCP 2.x

**Recurso**: `002-mcp-sdk-v2-migration` | **Data**: 2026-12-24

Conforme a spec, este recurso não envolve dados de usuário persistidos. O "modelo" abaixo
documenta as entidades do repositório tocadas pela migração e suas regras de validação —
servem como insumo para `tasks.md` e para o checklist final (SC-002/SC-003).

## 1. Entidades

### 1.1 Manifesto de dependências (`package.json`)

| Campo | Estado atual | Estado pós-migração | Regra |
|---|---|---|---|
| `dependencies["@modelcontextprotocol/sdk"]` | `^1.32.3` | **removido** | R1 — nenhum resíduo no manifesto nem na árvore instalada (FR-001, SC-002) |
| `dependencies["@modelcontextprotocol/server"]` | ausente | `^2.6.0` | R2 — faixa caret na linha 2.x estável (D3/FR-008) |
| `dependencies["@modelcontextprotocol/client"]` | ausente | `^2.6.0` | R2; uso efetivo em testes/exemplos (Q1-A) |
| `devDependencies["@modelcontextprotocol/node"]` | ausente | `^2.1.3` | R3 — somente `examples/express-http/server.ts` (D8); papel único documentado |
| `dependencies["zod"]`, `dependencies["graphql"]` | `^4.6.7`, `^17.1.0` | **inalterados** | R4 — sem mudança de versão de zod (compatibilidade D5 verificada) |

### 1.2 Arquivos-fonte com import do pacote legado (inventário verificado em D9)

| Camada | Arquivos | Mudança esperada |
|---|---|---|
| Produção (`src/`) | `schema-to-mcp.ts`, `registration/tools.ts`, `registration/resources.ts` | Somente linhas de import (símbolos mantidos; ver contracts/import-mapping.md). Nenhuma mudança lógica além do que a compilação exigir |
| Testes (`src/**/*.spec.ts`) | `schema-to-mcp.spec.ts`, `error-propagation.spec.ts`, `registration/resources.spec.ts` | Imports atualizados; **asserções intocadas** (D6 — nenhuma mudança comportamental v2 afeta os casos existentes) |
| Exemplos (`examples/`) | `quickstart-stdio/{server,client}.ts`, `express-http/{server,client}.ts` | Imports atualizados; no server HTTP, troca de classe/transporte conforme mapeamento (D2 linha 3), preservando opções e fluxo Express |
| Documentação | `README.md`, `README.pt-br.md`, `examples/README.md` | Trechos de código com os novos imports (FR-007) |
| Histórico (`specs/001-*`, corpo da constituição) | — | **Não alterados** (contexto histórico; D9) |

### 1.3 Contrato público da biblioteca (entidade imutável)

`schemaToMcp(options: SchemaToMcpOptions): void` e os tipos exportados por `src/index.ts` —
detalhado em [contracts/public-api-baseline.md](./contracts/public-api-baseline.md). A migração
não tem autoridade para alterar esta entidade; qualquer divergência detectada na validação é
regressão bloqueante (gate de merge / SC-003/SC-005).

## 2. Regras de validação (derivadas da spec)

- **R1 — Zero legado**: busca por `@modelcontextprotocol/sdk` em arquivos vivos do repositório
  (excluindo `node_modules`, `dist*`, artefatos históricos `specs/001-*` e menções históricas
  na constituição) deve retornar 0 ocorrências; `npm ls @modelcontextprotocol/sdk` deve reportar
  ausente (direta ou transitiva). Verificação automatizável — see quickstart V2.
- **R2 — Faixa estável**: cada pacote da família declarado com caret sobre a linha 2.x corrente.
- **R3 — Papel único**: `@modelcontextprotocol/node` aparece apenas no exemplo HTTP; se qualquer
  outro arquivo passar a importá-lo, a justificativa YAGNI (Princípio IV) precisa ser registrada
  antes do merge.
- **R4 — Equivalência observável**: lista de tools/resources, nomes kebab-case determinísticos,
  envelopes de erro canônico e validação de entrada idênticos pré/pós-migração para o mesmo schema
  (SC-003). Baseline comparativo capturado no quickstart (V4) antes do merge.
- **R5 — Suíte verde integral**: 100% dos testes existentes passam com coverage ≥95% global, sem
  redução de asserções comportamentais (SC-001; D6 garante que nenhuma re-baselining é necessária).

## 3. Transições de estado

Não aplicável — a biblioteca não possui máquinas de estado persistentes. O único "estado"
relevante é o grafo de dependências instalado: `sdk presente` → (cutover) → `server+client presentes, sdk ausente`, com transição validada por R1/R2 antes do merge.