---

description: "Lista de tarefas para a migração da dependência MCP (002-mcp-sdk-v2-migration)"
---

# Tarefas: Migração da dependência MCP (`@modelcontextprotocol/sdk` → pacotes MCP 2.x)

**Entrada**: Documentos de design de `specs/002-mcp-sdk-v2-migration/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Pré-requisitos**: plan.md ✓, spec.md ✓ (US1 P1, US2 P2, US3 P3), research.md ✓ (mapeamento D2 normativo), data-model.md ✓ (regras R1–R5), contracts/ ✓ (public-api-baseline.md, import-mapping.md M1–M9), quickstart.md ✓ (V1–V6)

**Testes**: A spec não solicita novos testes — a equivalência é provada pelas suítes existentes, que funcionam como especificação executável (Princípio III da constituição; D6 do research demonstrou que nenhuma asserção existente é afetada pelas mudanças comportamentais v2). **Não criar tarefas de escrita de novos testes**; as tarefas de verificação abaixo (T010, T015, T020) cumprem o papel de gates vermelho-verde: qualquer divergência observada exige correção da causa via ciclo TDD com justificação registrada — nunca enfraquecimento de asserções.

**Organização**: tarefas agrupadas por história de usuário. Nota de sequência: US2 (P2) vem após US1 e US3 porque seu critério de aceitação 3 ("zero ocorrências em fontes, exemplos **e** documentação") depende estruturalmente da conclusão de todas as reescritas de import — é o incremento de consolidação/cutover. Cada fase mantém o repositório compilável: os novos pacotes são adicionados na Fase 2 e o pacote legado só sai na Fase 5.

## Formato: `[ID] [P?] [História] Descrição`

- **[P]**: Pode rodar em paralelo (arquivos diferentes, sem dependências entre si)
- **[História]**: US1/US2/US3 conforme spec.md; fases Setup/Fundacional/Refinamento sem rótulo
- Caminhos exatos de arquivos nas descrições; mapeamentos "M#" remetem a `contracts/import-mapping.md` §1

## Fase 1: Configuração (Infraestrutura Compartilhada)

**Propósito**: Capturar o estado pré-migração que servirá de baseline objetivo para os gates de equivalência.

- [X] T001 Capturar o baseline pré-migração no HEAD atual da branch (quickstart.md V1): executar `npm ci && npm test`, `npm run build` e `npm run build:example`; registrar saída de testes/coverage e cópia dos `.d.ts` públicos de `dist/` em local fora do controle de versão (ex.: arquivo gitignore ou anotação no terminal); preencher o campo "Registro deste passo" em quickstart.md V1 com data/responsável

**Checkpoint**: Baseline capturado — as fases seguintes só podem ser validadas por comparação a ele

---

## Fase 2: Fundacional (Pré-requisitos Bloqueantes)

**Propósito**: Disponibilizar os pacotes MCP 2.x na árvore de dependências sem quebrar o build (o pacote legado permanece intencionalmente até a Fase 5 — estado transitório documentado).

- [X] T002 Atualizar `package.json`: adicionar em `dependencies` `"@modelcontextprotocol/server": "^2.6.0"` e `"@modelcontextprotocol/client": "^2.6.0"`, e em `devDependencies` `"@modelcontextprotocol/node": "^2.1.3"` (somente para exemplos), conforme data-model.md §1.1 — linhas `dependencies["@modelcontextprotocol/server"]`/`["@modelcontextprotocol/client"]` (regra R2, faixa caret na linha 2.x) e devDependencies node (regra R3, papel único documentado em research D8); **manter** `"@modelcontextprotocol/sdk": "^1.32.3"` nesta fase (remoção pertence a T016/R1)
- [X] T003 Executar `npm install` no repositório raiz e verificar: (a) versões 2.6.x resolvidas para server/client (`npm ls @modelcontextprotocol/server @modelcontextprotocol/client @modelcontextprotocol/node`); (b) entradas CommonJS resolvíveis via `node -e "require('@modelcontextprotocol/server'); require('@modelcontextprotocol/client/stdio')"` (evidência D4); (c) `npx tsc --noEmit` passa com a árvore antiga+nova coexistindo

**⚠️ CRÍTICO**: Nenhuma história começa antes desta fase — todas as reescritas de import dependem dos pacotes instalados

**Checkpoint**: Fundação pronta — stories podem prosseguir

---

## Fase 3: História de Usuário 1 - Consumidor não percebe a troca de pacotes MCP (Prioridade: P1) 🎯 MVP

**Objetivo**: Código de produção e suítes da biblioteca passam a consumir exclusivamente os pacotes 2.x, com API pública, nomes de tools/resources e comportamento observável idênticos ao baseline (FR-001 parcial, FR-002, FR-004; SC-003, SC-005).

**Teste independente**: `npm run build` + suíte Jest completa verde com coverage ≥95% — as asserções existentes (nomes kebab-case determinísticos, envelopes de erro canônicos, validação pré-execução) provam a equivalência sem tocar em exemplos nem no manifesto.

### Implementação da História 1

> Regra transversal desta fase: nas camadas `src/`, **somente linhas de import mudam** (regra 1 do contrato de mapeamento); nenhuma lógica/nome/asserção é tocada. Exceções tipográficas mínimas exigidas pela compilação devem ser registradas na tarefa.

- [X] T004 [P] [US1] Migrar imports em `src/schema-to-mcp.ts`: `McpServer` de `@modelcontextprotocol/sdk/server/mcp.js` → `@modelcontextprotocol/server` (M1); atualizar o comentário obsoleto "SDK v1.x synchronous duplicate-registration messages" (linha ~32) para referir a linha 2.x adotada — mensagem verificada idêntica no dist 2.6.0 (research D6); regex `DUPLICATE_REGISTRATION_MESSAGE` intocada
- [X] T005 [P] [US1] Migrar imports em `src/registration/tools.ts`: tipo `McpServer` → `@modelcontextprotocol/server` (M1, import type-only); sem outras mudanças
- [X] T006 [P] [US1] Migrar imports em `src/registration/resources.ts`: `McpServer`/tipos `ReadResourceCallback`, `ReadResourceTemplateCallback` e valor `ResourceTemplate` → `@modelcontextprotocol/server` (M1+M2); sem outras mudanças
- [X] T007 [P] [US1] Migrar imports em `src/schema-to-mcp.spec.ts`: `Client` → `@modelcontextprotocol/client` (M5), `InMemoryTransport` → `@modelcontextprotocol/server` (M8 — importação única do símbolo nos testes, regra D2), `McpServer` → `@modelcontextprotocol/server` (M1), tipos → reexport da raiz (M9); asserções intocadas
- [X] T008 [P] [US1] Migrar imports em `src/error-propagation.spec.ts`: mesmos mapeamentos de T007 (M5, M8, M1, incl. `CallToolResult` via M9); asserções intocadas — incluindo os casos `REGISTRATION_CONFLICT` que dependem das mensagens exatas do SDK (D6)
- [X] T009 [P] [US1] Migrar imports em `src/registration/resources.spec.ts`: mesmos mapeamentos de T007 (M5, M8, M1, M9); asserções intocadas
- [X] T010 [US1] Verificar equivalência da US1 (quickstart V3 parcial + V4): `npm run build` sem erros; `npm test` completo verde com coverage ≥95% global (R5 do data-model); `git diff` restrito a `src/**/*.spec.ts` contém exclusivamente alterações de import (regra 2 do contrato de mapeamento); diff dos `.d.ts` públicos de `dist/` vs. baseline do T001 limita-se ao caminho de import documentado em M1/public-api-baseline §4 (R4). Qualquer divergência: ciclo vermelho-verde-refatorar com justificação registrada antes de prosseguir

**Checkpoint**: Biblioteca 100% sobre os pacotes 2.x; suíte completa prova a equivalência observável — US1 testável isoladamente

---

## Fase 4: História de Usuário 3 - Exemplos executáveis ponta a ponta (Prioridade: P3)

> *Sequenciada antes de US2 por dependência estrutural documentada na seção "Organização" acima: o critério de zero-ocorrências da US2 abrange os exemplos.*

**Objetivo**: Os quatro arquivos de exemplo consomem os pacotes 2.x e ambos os fluxos documentados executam com paridade funcional (FR-006; SC-004).

**Teste independente**: `npm run example` (stdio) e o par `example:http:server` + `example:http:client` (HTTP/Express) encerram exit 0 com listagem de tools/resources e ao menos uma invocação bem-sucedida — sem depender da suíte Jest nem do manifesto final.

### Implementação da História 2* (US3)

- [X] T011 [P] [US3] Migrar `examples/quickstart-stdio/server.ts`: `McpServer` → `@modelcontextprotocol/server` (M1); `StdioServerTransport` de `sdk/server/stdio.js` → `@modelcontextprotocol/server/stdio` (M3)
- [X] T012 [P] [US3] Migrar `examples/quickstart-stdio/client.ts`: `Client` → `@modelcontextprotocol/client` (M5); `StdioClientTransport` de `sdk/client/stdio.js` → `@modelcontextprotocol/client/stdio` (M6); tipos `CallToolResult`/`Tool` → reexport da raiz do client (M9)
- [X] T013 [P] [US3] Migrar `examples/express-http/server.ts`: `StreamableHTTPServerTransport` → **`NodeStreamableHTTPServerTransport`** de `@modelcontextprotocol/node` (M4) — construtor, opções e fluxo Express existentes preservados exatamente (regra 3 do contrato de mapeamento; wrapper fino sobre transporte web-standard, research D2/D8); `McpServer` → M1
- [X] T014 [P] [US3] Migrar `examples/express-http/client.ts`: `StreamableHTTPClientTransport` de `sdk/client/streamableHttp.js` → entrada raiz de `@modelcontextprotocol/client` (M7); `Client` → M5; tipos → M9
- [X] T015 [US3] Verificar exemplos ponta a ponta (quickstart V5): `npm run build:example` sem erros; `npm run example` exit 0; servidor HTTP (`npm run example:http:server`) no terminal A + `npm run example:http:client` no terminal B, ambos exit 0 com descoberta de tools/resources e invocação concluída (SC-004)

**Checkpoint**: Exemplos functionalmente equivalentes pós-migração — US3 testável isoladamente

---

## Fase 5: História de Usuário 2 - Manutenção: repositório limpo de legados e suíte verde (Prioridade: P2)

**Objetivo**: Remoção física do pacote legado e comprovação do repositório limpo — zero ocorrências em fontes, exemplos e documentação pública, árvore instalada sem sdk, suíte integral verde (FR-001, FR-004 global; SC-001, SC-002).

**Teste independente**: `npm ls @modelcontextprotocol/sdk` vazio + busca textual zero no repositório vivo + `npm test` 100% verde com coverage ≥95%.

### Implementação da História 2

- [X] T016 Remover `"@modelcontextprotocol/sdk"` de `dependencies` em `package.json` (data-model.md §1.1, linha `dependencies["@modelcontextprotocol/sdk"]` — regra R1: nenhum resíduo no manifesto; FR-008/SC-002); executar `npm ci`; confirmar que apenas server/client (deps) e node (devDep) da família MCP permanecem
- [X] T017 [P] [US2] Atualizar trechos de código em `README.md`: substituir imports do sdk legado pelos correspondentes das tabelas M1–M9 de `contracts/import-mapping.md` §1 (exemplo quickstart stdio: McpServer/StdioServerTransport conforme M1/M3); nenhuma referência legada sobrevive (FR-007)
- [X] T018 [P] [US2] Atualizar trechos de código em `README.pt-br.md`: mesmas substituições de T017, mantendo paridade com a versão em inglês (FR-007)
- [X] T019 [P] [US2] Atualizar `examples/README.md`: referência única ao conjunto de dependências MCP adotado (research D9 — hoje menciona `@modelcontextprotocol/sdk` na linha de instalação)
- [X] T020 Verificar repositório limpo (quickstart V2 + V3 final): `npm ls @modelcontextprotocol/sdk` → ausente (direta/transitiva, R1); busca textual por `@modelcontextprotocol/sdk` no repositório vivo (`--include="*.ts" --include="*.md" --include="*.json"`, excluindo `node_modules`, `dist*`, `specs/001-*` e a nota histórica da constituição) → zero ocorrências; `npm test` integral verde com coverage ≥95% (R4/R5); gates V2+V3 do quickstart marcados como concluídos

**Checkpoint**: Cutover completo — US2 testável isoladamente na árvore final

---

## Fase 6: Refinamento & Preocupações Transversais

**Propósito**: Correções transversais exigidas pela constituição e fechamento da evidência de validação.

- [X] T021 Corrigir a defasagem registrada em `AGENTS.md` conforme a regra v1.2.0 de "Documentação sincronizada com o repositório": a seção "Current toolchain state" afirma ausência de `tsconfig.json`/build/testes quebrados — estado verificado como falso (research D9: tsconfig existe com `"types": ["jest", "node"]`, suíte verde no baseline); substituir por descrição correta do toolchain e do novo conjunto de dependências MCP (server/client/node 2.x), mantendo o restante do arquivo íntegro
- [X] T022 Fechar a evidência de validação: executar a cadeia completa quickstart V2→V6 uma última vez na árvore final, registrar status de cada gate na tabela "Encerramento — gates finais" de quickstart.md e confirmar que nenhum `[NEEDS CLARIFICATION]` resta em `spec.md`/`checklists/requirements.md`; revisar se `plan.md` (reavaliação pós-design) continua fiel ao estado entregue

---

## Dependências & Ordem de Execução

### Dependências entre Fases

- **Fase 1 (T001)**: sem dependências — começa imediatamente; seu baseline alimenta T010 (V4)
- **Fase 2 (T002→T003)**: T003 depende de T002; BLOQUEIA todas as histórias (pacotes precisam estar instalados)
- **Fase 3 (US1, T004–T009 → T010)**: depende da Fase 2; T004–T009 são paralelos entre si (arquivos distintos); T010 depende de todos + do baseline do T001
- **Fase 4 (US3, T011–T014 → T015)**: depende da Fase 2; T011–T014 paralelos entre si; T015 depende das quatro. Paralelizável com a Fase 3 após T003 (arquivos de `examples/` não interferem em `src/`), desde que o commit final mantenha o build verde
- **Fase 5 (US2, T016 → T017/T018/T019 → T020)**: depende da conclusão das Fases 3 e 4 (criterio de zero ocorrências é repo-wide); T017–T019 paralelos entre si após T016; T020 é o gate final da fase
- **Fase 6**: T021 pode ser feito em paralelo com T016–T019 (arquivo distinto, sem dependência lógica); T022 depende de tudo

### Ordem recomendada (mantendo build verde a cada commit)

```
T001 → T002 → T003 → { T004..T009 ∥ T011..T014 } → T010, T015 → T016 → { T017 ∥ T018 ∥ T019 } (∥ T021) → T020 → T022
```

### Estratégia MVP Primeiro (apenas História de Usuário 1)

1. Conclua as Fases 1 e 2 (configuração + fundacional — crítico, bloqueia tudo)
2. Conclua a Fase 3 (US1): biblioteca 100% em MCP 2.x com suíte completa verde
3. **PARE E VALIDE**: compare lista de tools/resources e envelopes de erro com o baseline do T001 (V4); demo via `npm test` — nenhum consumidor precisa alterar código (SC-005)
4. Em seguida, incrementos independentes: Fase 4 (exemplos), Fase 5 (cutover/limpeza), Fase 6 (docs transversais)

## Notas

- Tarefas [P] = arquivos diferentes, sem dependências entre si dentro da fase
- O rótulo [História] mapeia a tarefa à história US correspondente para rastreabilidade; fases Setup/Fundacional/Refinamento não recebem rótulo
- US2 aparece na Fase 5 (não na ordem de prioridade literal) pela dependência estrutural documentada — sua definição de pronto exige exemplos E docs limpos
- Não há "verificar falha antes de implementar" no sentido estrito (nenhum teste novo será criado); os gates T010/T015/T020 provam a equivalência contra o baseline e qualquer regressão descoberta é tratada via ciclo vermelho-verde-refatorar com justificação registrada — nunca por ajuste de asserções
- Commit após cada tarefa ou grupo lógico; nenhum segredo/credencial envolvido nesta feature
