# Plano de Implementação: Integração Apollo Server como plugin

**Branch**: `004-apollo-server-plugin` | **Data**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

## Resumo

Entregar a biblioteca `graphql-schema-to-mcp` como um plugin padrão do Apollo Server: uma fábrica (`apolloMcpPlugin`) que retorna um objeto estruturalmente compatível com `ApolloServerPlugin`, registrando no ciclo de vida do Apollo um listener HTTP dedicado que serve as tools/resources MCP derivadas do schema já hospedado pelo Apollo Server. A conversão schema→artefatos MCP reutiliza integralmente `schemaToMcp` (nenhuma regra nova de mapeamento), e o transporte HTTP segue o padrão stateless já consolidado no repositório (`NodeStreamableHTTPServerTransport`, um transporte por request). A integração é estritamente opt-in: nenhum consumidor sem Apollo instala ou carrega qualquer coisa nova, e a API pública existente permanece inalterada.

## Contexto Técnico

**Linguagem/Versão**: TypeScript (strict), Node.js CommonJS (`"type": "commonjs"`), alvo de compilação ES2022 conforme `tsconfig.json`. O caminho do plugin exige Node ≥ 22.18 apenas no lado do consumidor que roda Apollo Server v6; a biblioteca core continua sem mudança de runtime mínimo.

**Dependências principais**:
- Existentes (runtime): `@modelcontextprotocol/server` ^2.6.0 (`McpServer`), `graphql` ^17.1.0, `zod` ^4.6.7.
- Promovida de devPara runtime: `@modelcontextprotocol/node` (deve sair de `devDependencies` para `dependencies`) — fornece `NodeStreamableHTTPServerTransport`, usado pelo listener HTTP do plugin e já demonstrado em `examples/express-http`.
- Apenas devDep (testes/exemplos): `@apollo/server` ^6.0.1 — **nunca importado por `src/`** (ver research D2); os testes/exemplos o usam para validar a integração real.

**Armazenamento**: N/A — feature sem persistência; estado apenas em memória durante o ciclo de vida da instância do Apollo.

**Testes**: Jest + ts-jest (configuração atual no `package.json`), com limiar mínimo de cobertura de 95% mantido (FR-008/SC-005). Novos testes seguem TDD (vermelho → verde → refatorar), incluindo testes de contrato schema→MCP reutilizando o padrão existente (`*.spec.ts` colocalizados em `src/`).

**Plataforma de destino**: Node.js (Linux/macOS/Windows) como servidor de processo;Apollo Server v4+ (alvo primário: v6.x, versão estável corrente verificada no registry na data desta pesquisa).

**Tipo de projeto**: biblioteca (pacote npm consumido por outras aplicações).

**Metas de desempenho**: sem metas numéricas novas — a feature não adiciona trabalho por requisição GraphQL além do transporte MCP padrão; o requisito mensurável da spec é descoberta/contrato idêntico (SC-001) e liberação de recursos em shutdown (SC-003).

**Restrições**:
- Zero dependência obrigatória de Apollo para quem não usa a integração (FR-005); `src/` não importa `@apollo/server` em nenhum formato (nem tipo).
- Erros visíveis ao cliente mantêm o envelope canônico único (`[graphql-schema-to-mcp] <CODE>: ...`, ver `src/errors.ts`) — sem stack traces/segredos.
- Nomes públicos estáveis: `schemaToMcp` e tipos associados inalterados; nenhuma tool/recurso renomeada (constituição + FR-005).
- Segredos nunca logados/impressos (constituição).

**Escala/escopo**: um listener MCP dedicado por instância de Apollo Server; múltiplas tools/resources conforme o schema do consumidor (sem limite novo — herda o mapeamento existente). Escopo acotado na spec: fora de escopo hot reload, transportes alternativos (stdio dentro do plugin), Apollo Client/Studio e gateways federados como cenário documentado (caso de borda da spec).

## Verificação da Constituição

*PORTÃO (GATE): deve passar antes da pesquisa da Fase 0. Reavaliado após o design da Fase 1 — ver seção "Reavaliação pós-design".*

| Princípio/Regra | Status | Evidência/Decisão |
|---|---|---|
| I. Schema como fonte de verdade | ✅ Atendido | O plugin não cria mapeamento próprio: chama `schemaToMcp({ schema, mcpServer })` com o schema fornecido pelo evento do Apollo (`service.schema`). Determinismo herdado integralmente. |
| II. Conformidade MCP + erros estruturados | ✅ Atendido | Transporte/protocolo via SDK MCP 2.x oficial; falhas de validação/execução já produzem envelope canônico em `src/errors.ts`; falhas de startup do plugin seguem a mesma disciplina (sem vazamento de internals ao cliente — detalhes em research D5). |
| III. TDD non-negotiable | ✅ Planejado | tasks.md (Fase 2) obrigatoriamente intercala testes antes do código; contratos da Fase 1 alimentam testes de contrato schema→MCP e de ciclo de vida (US2/SC-003). |
| IV. YAGNI / dependências mínimas | ✅ Atendido com uma exceção documentada | Nenhuma dependência nova de runtime além da promoções de `@modelcontextprotocol/node` (papel claro: transporte HTTP do listener — research D3); Apollo permanece fora do grafo obrigatório; nenhuma abstração extra (factory plana, sem classes de gestão de estado além do mínimo). |
| Runtime CommonJS + versão mínima alinhada ao SDK MCP | ✅ Atendido | Sem alteração de módulo; Node ≥ 22.18 exigido apenas pelo lado Apollo v6 (requisito do próprio Apollo, não da biblioteca). |
| Segredos fora de git/logs | ✅ Atendido | Options do plugin não transportam credenciais; nenhuma adição de logs sensíveis. |
| Nomes públicos estáveis (MAJOR em renome) | ✅ Atendido | Superfície existente preservada byte a byte (`src/index.ts` inalterado); adição é puramente retrocompatível. |
| Documentação sincronizada (README/AGENTS) | ✅ Planejado | Task de atualização da documentação com o novo intervalo/entrada `apolloMcpPlugin` faz parte do escopo (FR-007). |

**Veredito do gate pré-Fase 0**: SEM violações — prosseguir. A única tensão potencial (adicionar `@apollo/server` ao projeto) foi resolvida no design: ele entra somente como devDep de testes/exemplos e nunca é importado por `src/`, mantendo o Princípio IV intacto (sem necessidade de entrada na tabela de Rastreamento de Complexidade).

## Estrutura do Projeto

### Documentação (este recurso)

```text
specs/004-apollo-server-plugin/
├── plan.md              # Este arquivo
├── research.md          # Saída da Fase 0 (decisões D1–D6)
├── data-model.md        # Saída da Fase 1
├── quickstart.md        # Saída da Fase 1 (validação ponta a ponta)
├── contracts/           # Saída da Fase 1
│   └── apollo-plugin.md # Contrato normativo da fábrica do plugin
├── checklists/requirements.md
└── tasks.md             # Fase 2 — NÃO criado por este comando
```

### Código-Fonte (raiz do repositório)

```text
src/
├── index.ts               # SUPERFÍCIE PÚBLICA EXISTENTE — inalterada (schemaToMcp + tipos)
├── apollo/
│   ├── plugin.ts          # fábrica apolloMcpPlugin(options?) → objeto de plugin estrutural
│   ├── listener.ts        # ciclo de vida do http.Server dedicado (start/drain/close, idempotente)
│   └── options.ts         # tipos locais + validação de opções (ApolloServerPluginLike estrutural)
├── errors.ts              # inalterado (reutilizado)
├── mapping/, registration/  # inalterados (reutilizados via schemaToMcp)
└── *.spec.ts               # testes colocalizados (padrão do repo); novos: apollo/*.spec.ts

examples/apollo-server/
├── server.ts              # ApolloServer v6 + plugin; npm script example:apollo
├── client.ts              # cliente MCP de verificação (Streamable HTTP)
└── README.md

package.json               # promoções/adições: ver research D3 e Fase 2
```

**Decisão de estrutura**: projeto único (padrão do repositório), sem subpastas `tests/` — a descoberta do Jest exige testes em `src/|test/|__test__/` (gotcha documentado no AGENTS.md). O novo diretório `src/apollo/` isola 100% da feature: se removido, o repositório volta exatamente ao estado anterior (prova estrutural da FR-005). `tsconfig.json` (`rootDir: ./src`) cobre os novos arquivos sem alteração; exemplos usam `tsconfig.examples.json` existente.

## Rastreamento de Complexidade

> Preenchido SOMENTE se a Verificação da Constituição tiver violações que precisam ser justificadas.

**Nenhuma violação registrada** — o gate pré-Fase 0 passou sem exceções e a reavaliação pós-design (abaixo) também não identificou necessidade de complexidade adicional além do plano atual. Tabela permanece vazia por intenção.

## Reavaliação pós-design (Fase 1 concluída)

- **Princípio I**: confirmado — `contracts/apollo-plugin.md` norma que o plugin só expõe artefatos derivados de `schemaToMcp`; nenhuma convenção implícita fora do schema foi introduzida no design.
- **Princípio II**: confirmado — contrato define que erros client-facing seguem exclusivamente o envelope existente; startup diagnostics ficam em log de servidor (nunca em respostas MCP), sem internals vazados.
- **Princípio III**: confirmado — data-model e contratos mapeiam 1:1 para testes planejados (ciclo de vida SC-003, paridade SC-001, envelope SC-004); tasks.mdherdarão essa estrutura na Fase 2.
- **Princípio IV**: confirmado — único custo novo é a promoção de `@modelcontextprotocol/node` (dependência já presente e usada no repo; papel claro no fluxo principal). Apollo permanece dev-only. Nenhuma camada/abstração extra além de `src/apollo/{plugin,listener,options}.ts`.
- **YAGNI reconfirmado contra alternativas**: listener dedicado em porta própria foi escolhido em vez de tentar montar rotas no app Express do consumidor (API não pública do Apollo) ou usar InMemoryTransport como interface principal (sem valor para clientes externos) — justificativas completas em research D1/D4.
