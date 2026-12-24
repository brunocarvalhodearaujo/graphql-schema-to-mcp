---

description: "Lista de tarefas de implementação do recurso 003-graphql-16-compat"
---

# Tarefas: Compatibilidade com GraphQL-JS >= 16

**Entrada**: Documentos de design de `specs/003-graphql-16-compat/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Pré-requisitos**: plan.md ✅, spec.md ✅ (3 histórias com prioridade), research.md ✅ (D1–D10 medidos), data-model.md ✅, contracts/dependency-compat.md ✅, quickstart.md ✅

**Testes**: O Princípio III da constituição torna TDD **não negociável** — as tarefas de teste/verificação abaixo são obrigatórias. A ordem adotada (documentada no plan.md e no research D4) é: neutralizar a infraestrutura de testes primeiro, depois os patches de produção com a suíte completa como oráculo em cada série. O estado "vermelho" desta feature já está medido nos spikes do research (erros TS2353/TS2707 em graphql@16 e as 9 falhas da alternativa B de mock) — não é necessário reproduzi-lo em tarefa própria.

**Organização**: tarefas agrupadas por história de usuário (US1 P1, US2 P2, US3 P3 do spec.md), com fases Setup/Fundacional/Polish sem rótulo de história.

## Formato: `[ID] [P?] [História] Descrição`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de tarefas incompletas)
- **[História]**: US1/US2/US3 — rastreabilidade aos cenários de aceitação do spec.md
- Caminhos exatos de arquivos nas descrições; caminhos relativos à raiz do repositório

## Convenções de caminho específicas deste projeto

- Projeto único TypeScript/CommonJS: código em `src/`, testes ao lado em `src/**/*.spec.ts` (nunca `tests/` — testRegex do Jest descobre apenas `src/|test/|__test__/`; ver AGENTS.md).
- Workflow CI novo em `.github/workflows/` (paralelo ao existente `publish.yml`, que não deve ser tocado).
- `examples/` e `tsconfig.examples.json` **intocados** nesta feature (research D8: pin `.d.mts` existe apenas na série 17).
- Nunca adicionar `--experimental-vm-modules` ao script de teste (AGENTS.md; quebra suites com Apollo v6 ESM-only).

---

## Fase 1: Configuração (Infraestrutura Compartilhada)

**Propósito**: garantir que a base atual está verde antes de qualquer mudança — referência obrigatória para a não-regressão (SC-005).

- [X] T001 Capturar a baseline verde na árvore atual (graphql@17.1.0): executar `npx tsc --noEmit` e `npm test` na raiz do repositório e registrar contagem de suítes/testes + resumo de cobertura como referência de comparação; nenhum arquivo é alterado nesta tarefa

**Checkpoint**: baseline confirmada (esperado: 12/12 suítes, 166/166 testes — números medidos no spike do research)

---

## Fase 2: Fundacional (Pré-requisitos Bloqueantes)

**Propósito**: neutralizar a infraestrutura de testes e declarar a faixa de versões — tudo o que as três histórias dependem. Conclusão desta fase **bloqueia** US1/US2/US3.

- [X] T002 Ampliar o range da dependência direta em `package.json`: `dependencies.graphql` de `"^17.1.0"` para `">=16 <18"`; executar `npm install` e confirmar que a árvore de dev continua resolvendo a série 17 e que `npx tsc --noEmit && npm test` seguem verdes (sem mudança de comportamento em runtime). Cita `data-model.md` — Entidade 1 "Faixa de versões suportada", campos `min`, `maxExclusive` e `seriesDeclaradas`; decisão research D3 (peerDependencies rejeitada)
- [X] T003 [P] Neutralizar os fixtures de default programático em `src/mapping/type-to-zod.spec.ts`: substituir a forma exclusiva da série 17 `{ type: GraphQLInt, default: { value: N } }` pela forma neutra aceita e normalizada equally nas duas séries (`defaultValue: N`) nos blocos de ~L222 e ~L242; reexecutar o arquivo no estado atual para confirmar que segue verde (nenhuma alteração em `src/mapping/type-to-zod.ts` nesta tarefa). Cita `data-model.md` — estrutura "defaultJSValueOf", invariantes I6/I7; research E1/D2
- [X] T004 [P] Substituir o padrão instável `jest.spyOn(require('graphql'), 'graphql')` por mock hoisted neutro de versão em `src/error-propagation.spec.ts` (~L123) e `src/registration/resources.spec.ts` (~L390): bloco `jest.mock('graphql', ...)` devolvendo `{...actual}` + função plain que delega para a implementação real + gancho explícito `__forceGraphqlRejection(fn | null)` acionado somente nos testes catastróficos e limpo em `finally` (padrão exato aplicado no spike do research D4, opção C — alternativa B com `jest.fn` de pass-through foi medida como falha: 9 testes quebrados por `resetMocks`); reexecutar os dois arquivos para confirmar verde na série atual. Cita `data-model.md` — estrutura "Mock neutro de versão nos specs", invariante I8; contracts G-C4

**Checkpoint**: fundação pronta — range declarado e suíte neutralizada de versão, ambas verdes na série atual; US1/US2/US3 podem começar

---

## Fase 3: História de Usuário 1 - Consumidor com GraphQL-JS 16.x usa a biblioteca sem conflito de versões (Prioridade: P1) 🎯 MVP

**Objetivo**: o código de produção funciona de forma idêntica em graphql@16 — instalação resolve sem conflito, `schemaToMcp()` carrega e gera tools/resources com contratos iguais aos da série atual, incluindo formato de erros estruturados (cenários de aceitação US1.1–US1.3).

**Teste independente**: projeto descartável com graphql@^16 instala a biblioteca empacotada localmente e executa `schemaToMcp(buildSchema(...))` sem erro; suíte completa verde em cópia isolada pinada na série 16 (quickstart V1/V2).

### Implementação da História 1

- [X] T005 [US1] Implementar a leitura dual-versione do default de argumento em `defaultJSValueOf` em `src/mapping/type-to-zod.ts` (~L68): manter o caminho AST (`value.astNode?.defaultValue` via `valueFromAST`) e acrescentar a ordem moderna→legada — tentar `value.default.value` (série ≥17) antes de cair no fallback `value.defaultValue` (série ≤16, valor já coercado), exatamente na ordem documentada em `data-model.md` — estrutura "defaultJSValueOf", invariante I6 (a ordem preserva o comportamento atual da série do repo); comentários novos em pt-BR conforme constituição. Estado vermelho desta tarefa: TS2353 `'default' does not exist in type 'GraphQLArgumentConfig'` sob graphql@16 (research E1, medido no spike)
- [X] T006 [P] [US1] Explicitar os genéricos `GraphQLField` → `GraphQLField<any, any>` em 3 pontos: `src/registration/tools.ts` L44 (`MappedTool.field`) e `src/registration/resources.ts` L64 (`QueryFieldCandidate.field`) e L110 (cast em `hasStrictIdField`); mudança puramente declaracional, sem efeito runtime; comentários novos (se houver) em pt-BR. Estado vermelho desta tarefa: TS2707 "Generic type 'GraphQLField<TSource, TContext, TArgs>' requires between 2 and 3 type arguments" sob graphql@16 (research E2)
- [X] T007 [US1] Verificar a equivalência na série mínima de forma isolada: em cópia descartável do repositório (rsync excluindo node_modules/.git/dist*), aplicar `npm pkg set dependencies.graphql="^16"`, remover o devDependency `@apollo/server` (a suíte nunca a importa — guard estático `src/apollo/optin.spec.ts`; peer pin `graphql ^17.1.0` dela causaria ERESOLVE sob v16; contracts G-C7), `rm package-lock.json && npm install`, então `npx tsc --noEmit && npm test`; esperado: 166/166 verdes com cobertura ≥95% nas 4 métricas (quickstart V2, passo série 16). Registrar o resultado nos campos `major`/`versaoExecutada`/`resultado` de `data-model.md` — Entidade 2 "Série validada" (evidência para G-C3..G-C5 e SC-001); nenhuma alteração em `examples/`
- [X] T008 [P] [US1] Simular o consumidor final: `npm pack` no repositório → projeto descartável com `graphql@^16 --save-exact` + instalação do tarball gerado → smoke `node -e` que imprime a versão resolvida, carrega `graphql-schema-to-mcp` e registra tools a partir de um schema mínimo (quickstart V1; contracts G-C1; SC-003). Esperado: zero conflito de resolução; ferramentas geradas com os mesmos nomes/contratos da série atual (os specs existentes em `src/registration/*.spec.ts` já pinam esses contratos — nenhum teste novo é necessário, research D7)

**Checkpoint**: nesta altura a História 1 deve estar totalmente funcional e testável de forma independente — biblioteca instalável e funcional sobre graphql@16.x

---

## Fase 4: História de Usuário 2 - Mantenedor: intervalo declarado, testado e documentado (Prioridade: P2)

**Objetivo**: a faixa passa a ser um artefato verificável — metadados públicos + docs comunicam a faixa explicitamente, CI prova equivalência por série e nada regrediu para quem hoje está na série atual.

**Teste independente**: inspeção dos metadados/docs (grep/node -p conforme quickstart V4) + jobs da matriz CI verdes em ambas as séries + suíte atual intacta.

### Implementação da História 2

- [X] T009 [US2] Criar `.github/workflows/test-matrix.yml`: workflow novo (não tocar `publish.yml`) com strategy matrix `graphql-series: ["16", "17"]` em Node 24; por job: `npm pkg set dependencies.graphql="^<série>"` → para a série ≠ atual, remover o devDependency `@apollo/server` via node one-liner (G-C7) → `rm package-lock.json && npm install` → `npx tsc --noEmit && npm test`; cada job publica sua saída de testes/coverage como artefato do run. Cada execução isolada alimenta o registro `data-model.md` — Entidade 2 "Série validada" (campos `major`, `versaoExecutada`, `resultado`, `dataValidacao`; invariantes I4/I5). Mecanismo e justificativa: research D6
- [X] T010 [P] [US2] Atualizar `README.md` e `README.pt-br.md` com uma subseção "Compatibilidade GraphQL-JS" (próxima de "Stack"/"Uso"): faixa `>=16 <18`, versão mínima 16.x, lista **fechada** de séries validadas (16, 17 — somente após o checkpoint da Fase 3 confirmar a série 16), nota de que examples ficam na série atual (research D8) e de que a falha em versões anteriores ocorre na resolução do npm com mensagem citando a faixa. Cita `data-model.md` — Entidade 1, campos `min`/`seriesDeclaradas`; contracts G-C8/G-C9; FR-002
- [X] T011 [P] [US2] Atualizar a seção "Current toolchain state" de `AGENTS.md`: registrar que `dependencies.graphql` agora é `>=16 <18` e existe matriz CI por série (`test-matrix.yml`). Regra doc-sync da constituição v1.2.0 (mudança de dependências/toolchain deve refletir nos docs) + FR-007. **Não reescrever a seção "Language"** — a divergência inglês×pt-BR está registrada na decisão research D9 para revisão humana do mantenedor; apenas constar o fato no corpo da tarefa/PR
- [X] T012 [US2] Verificar a não-regressão da série atual: confirmar que a árvore de dev resolve graphql@17.x sob o novo range, executar `npm test` completo (verde, 166/166) e revisar `git diff` do incremento garantindo que nenhuma superfície pública foi tocada — barrel `src/index.ts`, nomes/envelopes de tools/resources e contratos inalterados; registrar evidência SC-005/G-C11/G-C12 (quickstart V6). Depende dos patches das Fases 2–3 já estarem na árvore

**Checkpoint**: faixa declarada em metadados+docs, matriz CI por série configurada e não-regressão da série atual comprovada

---

## Fase 5: História de Usuário 3 - Consumidor em versão anterior à mínima: sinalização clara (Prioridade: P3)

**Objetivo**: quem tenta instalar fora da faixa recebe sinal compreensível na instalação e nunca uma afirmação ambígua nos docs; nenhum runtime version-check existe por design (research D5).

**Teste independente**: instalação forçada com graphql@^15 falha com ERESOLVE do npm citando pacote/faixa/versão presente — sem tocar em nenhum outro cenário da feature.

### Implementação da História 3

- [X] T013 [US3] Verificar o sinal de fora-da-faixa: projeto descartável com `graphql@^15 --save-exact` + instalação do tarball da biblioteca → confirmar que a falha ocorre **na resolução** do npm, com mensagem citando o pacote, o range aceito (`>=16 <18`) e a versão presente; nenhum erro interno/opaco da biblioteca é alcançado (não há runtime check — G-C2/G-C10). Esperado documentado no quickstart V5; FR-006/SC: nenhum step de código além da verificação
- [X] T014 [P] [US3] Auditar a comunicação pública quanto à faixa mínima: `node -p "require('./package.json').dependencies.graphql"` + grep por menções de compatibilidade em `README.md`, `README.pt-br.md` e `AGENTS.md`; confirmar que mínimo (16.x) e séries validadas aparecem de forma inequívoca e que nada sugere suporte a versões anteriores (quickstart V4; contracts G-C8/G-C10; SC-004). Correções eventuais são limitadas aos mesmos arquivos da T010/T011

**Checkpoint**: sinalização fora-da-faixa comprovada na instalação e inequívoca nos docs

---

## Fase 6: Refinamento & Preocupações Transversais

**Propósito**: fechamento conforme os gates de merge da constituição v1.2.0 (suíte verde com evidência TDD; aderência constitucional; docs sincronizados).

- [X] T015 [P] Reexecutar o quickstart completo (V1–V6) na árvore final e registrar os resultados no corpo do PR/commit: V1 consumidor 16, V2 suíte por série, V3 equivalência de contratos, V4 metadados/docs, V5 sinal <16, V6 não-regressão; confirmar `npm test` final verde na raiz com o range novo e nenhum artefato gerado (coverage/, junit.xml) staged
- [X] T016 Revisar a aderência constitucional do incremento inteiro: artefatos narrativos em pt-BR (constituição, Regras de Idioma), comentários novos em código em pt-BR (T003–T006), nenhum rename de superfície pública (regra de estabilidade), zero novas dependências (Princípio IV — research D10), exemplos intocados (D8) e docs sincronizados (gate 3); violações bloqueiam o merge até correção

---

## Dependências & Ordem de Execução

### Dependências entre Fases

- **Fase 1 (T001)**: sem dependências — começar imediatamente
- **Fase 2 (T002–T004)**: depende da Fase 1; **bloqueia** todas as histórias. T003 e T004 são [P] entre si e em relação a T002 (arquivos distintos)
- **Fase 3 US1 (T005–T008)**: depende da Fase 2. Dentro dela: T006 é [P] de T005 (arquivos distintos), mas **a verificação só roda com ambos aplicados**; T007 e T008 são [P] entre si (canais independentes — suíte isolada × consumer simulation) e dependem de T005+T006
- **Fase 4 US2 (T009–T012)**: depende da Fase 2; T010/T011 devem aguardar o checkpoint da Fase 3 (a lista de séries validadas só é honesta após a série 16 verde em T007). T009 pode começar assim que a Fase 2 terminar (workflow novo, arquivos distintos dos demais)
- **Fase 5 US3 (T013–T014)**: depende apenas da Fase 2 (tarball com range novo — produto do T002); T013 e T014 são [P] entre si; podem avançar em paralelo às Fases 3–4
- **Fase 6 (T015–T016)**: depende de todas as anteriores

### Ordem mínima crítica

```
T001 → T002 ─┬→ T005 ─┬→ T007 ─┐   (US1 — MVP)
             │  T006 ─┘         ├→ T012 → T015/T016
             ├→ T003, T004      │
             ├→ T009 (independente após Fase 2)
             ├→ T013, T014 (paralelo)
             └→ [checkpoint US1] → T010, T011 ─┘
```

### Estratégia MVP Primeiro (somente História de Usuário 1)

1. Conclua a Fase 1 (T001 — baseline verde)
2. Conclua a Fase 2 (T002–T004 — range declarado + testes neutralizados)
3. Conclua a Fase 3 (T005–T008 — patches + verificações na série 16)
4. **PARE E VALIDE**: execute o quickstart V1/V2 de forma independente e compare com a baseline do T001
5. só então avance para US2/US3/Polish

## Exemplos de Execução Paralela por História

- **US1 (Fase 3)**: após Fase 2 → `T005 ∥ T006` (edições em arquivos distintos); depois `T007 ∥ T008` (suíte isolada × simulation de consumidor, sem conflito)
- **US2 (Fase 4)**: `T009 ∥ (T010 + T011 após checkpoint US1)`; `T012` por último nesta fase
- **US3 (Fase 5)**: `T013 ∥ T014`, ambos paralelizáveis com as Fases 3–4 assim que T002 existir

## Notas

- Tarefas [P] = arquivos diferentes e sem dependência de tarefas incompletas
- Cada história é completável e testável de forma independente; checkpoints marcam os pontos de validação
- Os "estados vermelhos" desta feature (erros TS sob graphql@16, falhas de mock medidas na alternativa B) já estão documentados com evidência no research.md — TDD satisfeito pela ordem neutralizar-testes→patchar-com-oráculo registrada no plan.md
- Cada história deve citar `data-model.md`/`contracts/` nas tarefas que tocam campos contraintados (T002/T009–T011 → Entidade 1; T007/T009 → Entidade 2; T003/T005 → estrutura defaultJSValueOf; T004 → invariante I8)
- Após cada tarefa ou grupo lógico, fazer commit — suíte `npm test` verde antes de cada merge (gate 1 da constituição)
- Evidência V5/T013 (medição pós-impl., npm 11.20.0): instalar com graphql <16 na raiz termina com exit 0 — sem ERESOLVE nem warning, com e sem `peerDependencies.graphql` experimental — montando cópia aninhada de graphql sob o pacote instalado; não há erro interno opaco da biblioteca. G-C10 foi emendado para satisfazer FR-006 pela ramificação "documentação pública" (emenda D3 no research.md; quickstart V5 reescrito; README(s) corrigidos). Nenhum runtime check foi introduzido (D5 preservado).
- Correção de redação da Fase 2: a expectativa de T003 "segue verde isoladamente" não se confirmou — os fixtures neutralizados só ficam verdes conjuntamente com T005 (leitura dual-versione); o estado vermelho intermediário (2 falhas) foi medido e resolvido na Fase 3.
- Decisão de commit: um único commit `feat` ao final — nenhum estado intermediário verificado-verde existe entre a fase 2 (vermelho medido) e a fase 3 atual, então divisão por tarefa criaria commits vermelhos, violando o gate 1 da constituição; precedente do repo é 1 commit por feature.
