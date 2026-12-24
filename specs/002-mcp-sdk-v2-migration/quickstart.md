# Quickstart de Validação (Fase 1): Migração MCP 2.x

**Recurso**: `002-mcp-sdk-v2-migration` | **Data**: 2026-12-24

Guia executável que comprova ponta a ponta o atendimento dos critérios de sucesso (SC-001…SC-005)
e das regras de validação do [data-model.md](./data-model.md) §2. Cada passo indica pré-requisitos,
comandos e resultado esperado; nenhum contém código de implementação (esse vive em `tasks.md`/Fase 2).

Referências: mapeamento de imports autoritativo → [contracts/import-mapping.md](./contracts/import-mapping.md); API imutável → [contracts/public-api-baseline.md](./contracts/public-api-baseline.md).

## Pré-requisitos

- Node.js instalado e no PATH (`node -v`); a versão mínima adotada deve estar alinhada aos
  `engines` dos pacotes MCP 2.x (verificar na instalação; registrado na constituição — Additional
  Constraints de runtime).
- npm disponível; repositório em branch de trabalho (`002-mcp-sdk-v2-migration`).
- Comando único de suíte: `npm test` (= jest com coverage e threshold global de 95%).

## V1 — Captura do baseline pré-migração (antes de qualquer alteração)

Executar no commit atual da branch, **antes** do cutover:

```sh
npm ci && npm test          # suíte completa verde; anotar % de coverage exibida
npm run build               # gera dist/ com os .d.ts atuais
npm run build:example       # valida compilação dos exemplos no estado atual
```

**Esperado**: suites 100% verdes (spot-check registrado em D9: suíte principal 16/16), coverage
≥95%, builds sem erros. Guardar a saída de `npm test` (números de teste/coverage) e uma cópia dos
`.d.ts` públicos de `dist/` para comparação no V4 — qualquer artefato de comparação deve ficar
fora do controle de versão.

**Registro deste passo**: baseline capturado em 2026-12-24 pelo implementador (sessão OpenCode, branch `002-mcp-sdk-v2-migration`, HEAD `650a1d2`). Resultado: 7 suites / 97 testes verdes; coverage Statements 99,45% · Branches 97,88% · Functions 100% · Lines 100%; `npm run build` e `npm run build:example` exit 0. cópias dos `.d.ts` públicos em `dist/` + snapshot de HEAD arquivados fora do controle de versão (diretório temporário da sessão).

## V2 — Ausência total do pacote legado (R1, SC-002)

Após o cutover das dependências e imports:

```sh
npm ci                                          # reinstala a árvore a partir do manifesto novo
npm ls @modelcontextprotocol/sdk               # esperado: "empty tree" / ausente (direta ou transitiva)
grep -rn --include="*.ts" --include="*.md" --include="*.json" "@modelcontextprotocol/sdk" . \
  | grep -v node_modules | grep -v dist | grep -v dist-examples \
  | grep -v specs/001- | grep -v specs/002- | grep -v ".specify/memory/constitution.md"
```

**Esperado**: nenhum resultado no `grep` (artefatos históricos `specs/001-*`, a nota histórica da
constituição e — por razões análogas — os documentos de design desta própria feature `specs/002-*`,
cujo sujeito é a migração e não podem omitir o nome do pacote legado; notas históricas em meta-
documentos como AGENTS.md devem evitar o identificador literal, mantendo apontadores para os docs
da feature) e `npm ls` confirmando ausência.
Falha aqui = bloqueio de merge independentemente do resto.

## V3 — Suíte integral verde (SC-001)

```sh
npm test
git diff --stat 'src/**/*.spec.ts' 2>/dev/null; git diff --name-only | grep -E "\.spec\.ts$" || true
```

**Esperado**: 100% dos testes passando com coverage ≥95% (statements/branches/functions/lines) e
`junit.xml`/coverage regenerados (artefatos já ignorados pelo git). O `git diff` dos arquivos de
teste deve conter **exclusivamente** alterações de import (regra 2 do contrato de mapeamento);
qualquer mudança em asserção exige justificação registrada antes do merge.

## V4 — Equivalência da API pública e das listas MCP (SC-003, SC-005)

```sh
npm run build                                  # regenera dist/ pós-migração
diff <(cat baseline-dists/index.d.ts) dist/index.d.ts   # superfícies de tipos públicas comparadas ao V1
npm test -- src/schema-to-mcp.spec.ts src/error-propagation.spec.ts src/registration/resources.spec.ts
```

**Esperado**: o único delta esperado nos `.d.ts` públicos é o caminho de import de `McpServer`
(documentado em M1 e no baseline §4); nenhuma assinatura, nome exportado ou tipo público muda. As
três suítes citadas — que fixam nomes determinísticos, envelopes de erro e validação pré-execução
— verdes sem alteração de asserções provam a equivalência observável (R4). Opcional complementar:
reproduzir o fluxo stdio do V5 e conferir visualmente a mesma lista de tools/resources do baseline.

## V5 — Exemplos ponta a ponta (FR-006, SC-004)

Usando os scripts npm já existentes do repositório:

```sh
# Fluxo stdio (cliente ↔ servidor em subprocesso):
npm run example            # build + cliente conecta e executa o fluxo documentado

# Fluxo HTTP (Express): servidor em um terminal, cliente no outro:
npm run example:http:server   # terminal A — aguarda "listening"
npm run example:http:client   # terminal B — descobre tools/resources e conclui a chamada
```

**Esperado**: ambos os fluxos encerram com sucesso (exit 0), o cliente lista as tools derivadas do
schema de demonstração (`examples/shared/demo-schema.ts`) e ao menos uma invocação conclui sem
erro. Falha no fluxo HTTP após a troca M4 → investigar opções do transporte preservadas conforme
regra 3 do contrato de mapeamento; nada além disso pode ser alterado no exemplo.

## V6 — Documentação sincronizada (FR-007)

```sh
grep -n "@modelcontextprotocol/sdk" README.md README.pt-br.md examples/README.md
```

**Esperado**: zero ocorrências; trechos de código dos READMEs usam exatamente os imports das
tabelas M1–M9 do contrato de mapeamento. Além disso, conforme a regra v1.2.0 de documentação
sincronizada, `AGENTS.md` deve deixar de afirmar que `tsconfig.json`/toolchain não existem (estado
verificado como defasado em D9) e refletir o novo conjunto de dependências MCP.

## Encerramento — gates finais

| Gate | Comando/evidência | Resultado registrado (árvore final, 2026-12-24) |
|---|---|---|
| V2 legado = 0 | `npm ls` + grep | ✅ `npm ls @modelcontextprotocol/sdk` → `(empty)`; grep → 0 ocorrências nos arquivos vivos (exclusão categorial de `specs/002-*` documentada na seção V2) |
| V3 suíte+coverage | `npm test` | ✅ 7 suítes / 97 testes verdes; coverage Statements 99,45% · Branches 97,88% · Functions 100% · Lines 100% (≥95%) |
| V4 API equivalência | diff `.d.ts` + suítes-chave | ✅ build HEAD vs. árvore pós-migração: exatamente 3 linhas de caminho de import (M1); diffs dos `*.spec.ts` exclusivamente de imports; nenhuma asserção tocada |
| V5 exemplos | scripts npm | ✅ `npm run example` exit 0 ("todas as verificações passaram ✔"); par HTTP (servidor `NodeStreamableHTTPServerTransport` em :3117 + cliente) ambos exit 0 com descoberta e invocação concluídas |
| V6 docs | grep READMEs/AGENTS | ✅ zero ocorrências em README.md / README.pt-br.md / examples/README.md / AGENTS.md; defasagem do toolchain corrigida (T021); nenhum `[NEEDS CLARIFICATION]` pendente na feature |

Qualquer passo falho: tratar como regressão no ciclo TDD vermelho-verde-refatorar (Princípio III) —
corrigir causa, nunca ajustar asserções para "passar"; reexecutar este guia do V2 em diante antes
do merge.