# Plano de Implementação: Migração da dependência MCP (`@modelcontextprotocol/sdk` → pacotes MCP 2.x)

**Branch**: `002-mcp-sdk-v2-migration` | **Data**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

## Resumo

Substituir integralmente o pacote legado `@modelcontextprotocol/sdk` (v1.32.x) pelos pacotes
da linha estável 2.x da família Model Context Protocol — `@modelcontextprotocol/server` (código
de produção e transportes de servidor), `@modelcontextprotocol/client` (API client-side usada em
testes e exemplos) e `@modelcontextprotocol/node` (apenas para o exemplo HTTP) — mantendo a API
pública da biblioteca, os nomes das tools/resources e o comportamento observável idênticos. A
migração é guiada por um mapeamento de imports v1→v2 verificado contra os artefatos publicados
dos pacotes 2.6.0 ([research.md D2](./research.md)), executado manualmente (D7) e validado pela
suíte existente + exemplos ponta a ponta ([quickstart.md](./quickstart.md)).

## Contexto Técnico

**Linguagem/Versão**: TypeScript 6.x (`typescript ^6.0.3`), Node.js CommonJS (`"type": "commonjs"`), target ES2022.

**Dependências principais**: `@modelcontextprotocol/server@^2.6.0`, `@modelcontextprotocol/client@^2.6.0` (runtime/testes); `@modelcontextprotocol/node@^2.1.3` (dev, somente exemplos); conservam-se `graphql ^17.1.0` e `zod ^4.6.7`. Removido: `@modelcontextprotocol/sdk`.

**Armazenamento**: N/A — a biblioteca é stateless entre processos; nenhuma persistência local ou remota é tocada pela migração.

**Testes**: Jest 30 + ts-jest (`npm test` = `jest --runInBand --no-cache --forceExit --coverage`, threshold global de 95% em statements/branches/functions/lines). Baseline verificado: suíte principal verde (16/16 em spot-check de 2026-12-24); a execução completa da suíte é gate obrigatório da implementação.

**Plataforma de destino**: Node.js (runtime alvo da constituição, módulo CommonJS); exemplos rodam em macOS/Linux com Express 5.

**Tipo de projeto**: biblioteca (pacote npm publicado) + exemplos executáveis documentados.

**Metas de desempenho**: nenhuma meta nova — a migração não altera requisitos de desempenho; a equivalência funcional é o objetivo (SC-003/SC-004).

**Restrições**: CommonJS obrigatório (compatibilidade 2.x verificada em D4); nomes públicos estáveis (constituição — sem renomeações); nenhum segredo/credencial envolto; zod v4 ≥4.2.0 compatível com os pacotes adotados (D5).

**Escala/escopo**: repositório pequeno e delimitado — 3 arquivos de `src/` referenciam o sdk, 3
suítes de teste, 4 arquivos de exemplo + 1 README de exemplos, 2 READMEs raiz, manifesto e
lockfile. Artefatos históricos de `specs/001-schema-to-mcp/*` não são alterados.

## Verificação da Constituição

*Gates aplicáveis (constitution v1.2.0), com avaliação pré-design e reavaliação pós-Fase 1:*

| # | Princípio/regra | Avaliação | Justificativa / evidência |
|---|---|---|---|
| 1 | **I — GraphQL como fonte de verdade** (schema→MCP determinístico) | ✅ Atende | A migração não toca o mapeamento: `src/mapping/*` e os registradores mantêm a lógica; testes de contrato existentes seguem como guardas executáveis do mapeamento (D6). |
| 2 | **II — Conformidade MCP** (entrada validada por JSON Schema derivado; erros estruturados sem vazamento) | ✅ Atende | Os pacotes 2.x são a linha estável oficial implementando a spec MCP vigente; zod v4 satisfy `StandardSchemaV1`; envelope de erros canônico preservado (mensagens de duplicidade idênticas verificadas no dist 2.6.0 — D6). Risco residual coberto pelos gates de merge/quickstart. |
| 3 | **III — TDD não negociável** | ✅ Atende | A mudança altera lógica existente: as suítes existentes (escritas antes, na feature 001) funcionam como especificação executável da equivalência pós-migração; qualquer divergência observada entra no ciclo vermelho-verde-refatorar. Nenhuma capacidade nova é criada sem teste — inaplicável por escopo. |
| 4 | **IV — YAGNI / dependências mínimas** | ✅ Atende | Cada pacote novo tem papel único e verificável: server (API de servidor usada), client (API client-side usada em testes/exemplos), node (apenas `examples/express-http` — D8). Codemod descartado por lack of proportional benefit (D7). Zod não é duplicado nem ampliado. |
| 5 | **Nomes públicos estáveis** (Additional Constraints) | ✅ Atende | Sem renomeação de tools/resources; SC-003 compara listas antes/depois como verificação objetiva. |
| 6 | **Idioma dos artefatos narrativos** (Regras de Idioma, obrigatório) | ✅ Atende | Este plano, research e todos os artefatos da feature foram redigidos em pt-BR; identificadores técnicos mantêm formato padrão. Nota: AGENTS.md contém instrução divergente ("English takes over") não refletida em emenda constitucional aprovada — a constituição prevalece; sincronização de AGENTS.md/README é tratada como tarefa (FR-007 + regra v1.2.0 de documentação sincronizada). |
| 7 | **Documentação sincronizada** (Development Workflow, v1.2.0) | ✅ Atende por desenho | FR-007 exige atualização dos READMEs pós-migração; o estado defasado pré-existente de AGENTS.md (tsconfig/testes) é corrigido no mesmo incremento conforme a regra. |
| 8 | **Segredos** | ✅ Atende | Nenhum segredo envolvido na migração. |

**Resultado do gate**: sem violações — prosseguir para a Fase 0. A reavaliação pós-design está na seção própria abaixo (a design não introduziu novas dependências nem novos caminhos de código além dos mapeados em D2/D8).

## Estrutura do Projeto

### Documentação (este recurso)

```text
specs/002-mcp-sdk-v2-migration/
├── plan.md              # Este arquivo (saída do __SPECKIT_COMMAND_PLAN__)
├── research.md          # Fase 0 — mapeamento v1→v2 verificado + decisões D1–D9
├── data-model.md        # Fase 1 — modelo das entidades do manifesto/imports + regras de validação
├── quickstart.md        # Fase 1 — validações executáveis end-to-end (mapeadas aos SCs)
├── contracts/           # Fase 1 — contrato imutável da API pública + mapeamento normativo de imports
│   ├── public-api-baseline.md
│   └── import-mapping.md
├── checklists/requirements.md
└── tasks.md             # Saída da Fase 2 (__SPECKIT_COMMAND_TASKS__ — NÃO criado por este comando)
```

### Código-Fonte (raiz do repositório — estrutura existente, nenhuma mudança de layout)

```text
src/                            # biblioteca publicada (rootDir: ./src → dist/)
├── index.ts                    # entrypoint; reexporta schemaToMcp e tipos públicos
├── schema-to-mcp.ts            # ORQUESTRADOR — migração: import McpServer + parser de duplicados (D6)
├── errors.ts                   # envelope canônico — SEM mudança esperada
├── mapping/                    # naming, type-to-zod, selection-set, descriptors — SEM mudança esperada
└── registration/               # tools.ts, resources.ts, registry.ts — migração: imports de tipos McpServer/ResourceTemplate

examples/                       # exemplos documentados (tsconfig.examples.json → dist-examples/)
├── quickstart-stdio/           # server.ts (StdioServerTransport) + client.ts (Client, StdioClientTransport)
├── express-http/               # server.ts (StreamableHTTPServerTransport→NodeStreamableHTTPServerTransport) + client.ts (StreamableHTTPClientTransport)
└── shared/                     # sem referências ao sdk (verificado) — SEM mudança

tests (in-source, padrão jest testRegex src/):  # schema-to-mcp.spec.ts, error-propagation.spec.ts, registration/resources.spec.ts, registration/tools.spec.ts(?)
src/*.spec.ts                   # migração: Client→client pkg, InMemoryTransport→server pkg (D2), McpServer/tipos→server pkg

package.json / package-lock.json # deps diretas + remoção do sdk; devDep @modelcontextprotocol/node (D8)
README.md / README.pt-br.md     # exemplos de import atualizados (FR-007)
AGENTS.md                        # correção da defasagem registrada na constituição (seção toolchain) — FR-007/regra v1.2.0
```

**Decisão de estrutura**: nenhuma criação/realocação de diretórios — a migração preserva o
layout vigente (`src/` único com testes in-source; exemplos fora do `rootDir` principal). Os
arquivos-alvo e suas mudanças exatas estão em [contracts/import-mapping.md](./contracts/import-mapping.md).

## Rastreamento de Complexidade

*Preenchido apenas se a Verificação da Constituição tiver violações que precisem ser justificadas.*

Nenhuma violação foi registrada — a tabela permanece vazia por design.

## Reavaliação pós-design (encerramento da Fase 1)

- **Gate re-checado após design**: as artefatos da Fase 1 (data-model, contracts, quickstart) não
  introduzem dependências, caminhos de código ou capacidades além dos mapeados em research D2/D8 —
  gates 1–8 seguem ✅.
- Q1 da spec foi resolvida pelo usuário (cutover completo) e registrada no corpo do spec antes
  deste plano; não resta nenhum `[NEEDS CLARIFICATION]` em nenhum artefato desta feature.
- Pronto para a Fase 2 (`/speckit.tasks`): o mapeamento D2 + o baseline D9 fornecem a base para
  decompor as tarefas com evidência TDD (suítes existentes como especificação da equivalência).