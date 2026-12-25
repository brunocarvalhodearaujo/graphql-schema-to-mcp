# Plano de Implementação: apolloMcpPlugin sobre http.Server Externo

**Branch**: `006-external-httpserver` | **Data**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

## Resumo

Substituir a criação/vinculação de listener HTTP dedicado do `apolloMcpPlugin` pela anexação do endpoint MCP (`POST /mcp`) a um `http.Server` fornecido pelo chamador. A opção `port` é removida da superfície pública (escopo MAJOR); `httpServer` torna-se obrigatório e validado síncronamente na fábrica. O plugin passa a ser um "anexador" de rota MCP: salva e preserva os listeners 'request' existentes do servidor, instala um dispatcher que roteia `/mcp` para o transporte MCP stateless (reutilizando integralmente `schemaToMcp`, as guardas de rota/método e o envelope canônico das features 004/005) e repassa tudo mais ao comportamento original. Rejeição determinística de duplicatas (FR-008), drain gracioso sem abortos (FR-005/Q2=A) e ciclo de vida integralmente propriedade do chamador (FR-005).

## Contexto Técnico

**Linguagem/Versão**: Node.js com TypeScript (`target: ES2022`, `module: commonjs`, `strict`); `tsconfig.json` existente na raiz. Sem mudanças de linguagem.

**Dependências principais**: nenhuma nova dependência runtime (YAGNI — Princípio IV da constituição). Reutilização integral de `node:http`, `@modelcontextprotocol/server` (`McpServer`), `@modelcontextprotocol/node` (`NodeStreamableHTTPServerTransport`) e do módulo interno `schemaToMcp`. `@apollo/server` permanece apenas como devDependency; o único uso em `src/` é o import de tipo aprovado em `plugin.ts` (regra estrutural revisada — commit 007d3a0), apagado em runtime pelo compilador.

**Armazenamento**: N/A — recurso puramente transitório/em memória, sem persistência.

**Testes**: Jest (`ts-jest`, CommonJS) com cobertura global ≥95% (threshold existente); suítes atuais em `src/apollo/*.spec.ts` que dependem de `port`/bind precisarão ser migradas para o modo servidor-externo no mesmo incremento (SC-004).

**Plataforma de destino**: Node.js CommonJS, mesma matriz de suporte já validada (`graphql >=16 <18`, séries 16/17 via workflow `test-matrix.yml`). Nenhum novo requirement de plataforma.

**Tipo de projeto**: biblioteca npm publicada (pacote `graphql-schema-to-mcp`).

**Metas de desempenho**: paridade com o comportamento dedicado atual — mesmo transporte stateless por request, sem overhead adicionado pelo dispatcher (custo O(1) por requisição na comparação de pathname). Sem novas metas numéricas além da paridade.

**Restrições**: `src/` importa `@apollo/server` apenas como tipos e apenas em `src/apollo/plugin.ts` (exceção aprovada — commit 007d3a0; todos os demais módulos ficam livres do pacote, pinado pelo guard estático em `src/apollo/optin.spec.ts`); nomes de ferramentas/recursos MCP publicados inalterados; erros apenas via envelope canônico `[graphql-schema-to-mcp] <CODE>: ...`; nenhum segredo logado/exposto.

**Escala/escopo**: mudança cirúrgica em `src/apollo/{options,plugin,listener}.ts` + barrel `src/index.ts`; migração de 4 suítes de teste (`options.spec`, `plugin.spec`, `lifecycle.spec`, `context.spec`) e do exemplo `examples/apollo-server/server.ts`. Nada além do diretório `src/apollo/` muda de superfície funcional.

## Verificação da Constituição

*GATES — avaliados antes da Fase 0 e reavaliados após o design (Fase 1).*

- **I. GraphQL como Fonte de Verdade**: PASS — nenhuma regra nova de schema→MCP; `/mcp` continua derivado 100% de `schemaToMcp`. A feature altera apenas ONDE o transporte HTTP é servido.
- **II. Conformidade com Protocolo MCP**: PASS — transport/stateless, validação JSON-Schema e envelope canônico permanecem os existentes (FR-004); erros estruturados sem internals vazados mantidos.
- **III. TDD (não-negociável)**: PASS por design do plano — cada mudança de comportamento entra via teste vermelho antes da implementação; suítes antigas de `port` são reescritas como testes do novo contrato (o próprio plano exige a migração na mesma incrementação, SC-004).
- **IV. YAGNI / Dependências Mínimas**: PASS — zero dependências novas; solução usa só o que já existe no fluxo principal.
- **Restrições adicionais**: nomes publicados estáveis — PASS (nenhum rename de ferramenta/recurso; remoção de option `port` é MAJOR documentado com nota de migração). Segredos nunca logados — PASS (mensagens novas seguem o padrão canônico já sanitizado).
- **Workflow / Documentação sincronizada**: ATENÇÃO agendada — AGENTS.md/README precisão refletir a remoção de `port` e o modo obrigatório `httpServer` (tarefa explícita nas tasks, gate 3 do workflow).

**Resultado do gate pré-Fase 0**: APROVADO sem violações que exijam justificativa na Tabela de Complexidade.

## Estrutura do Projeto

### Documentação (este recurso)

```text
specs/006-external-httpserver/
├── plan.md              # Este arquivo
├── research.md          # Saída da Fase 0
├── data-model.md        # Saída da Fase 1
├── quickstart.md        # Saída da Fase 1
├── contracts/           # Saída da Fase 1
│   └── external-httpserver-plugin.md
└── tasks.md             # Saída da Fase 2 (comando /speckit.tasks — NÃO criado aqui)
```

### Código-Fonte (raiz do repositório — estado atual, sem mudanças de layout)

```text
src/
├── apollo/
│   ├── options.ts       # ApolloMcpPluginOptions + validação (perde `port`, ganha `httpServer`)
│   ├── plugin.ts        # fábrica opt-in (deixa de criar/listenar listener dedicado)
│   ├── listener.ts      # reestruturado: dispatcher de anexação em vez de server próprio
│   └── *.spec.ts        # suítes migradas para o modo servidor-externo
├── index.ts             # barrel público (tipo de opção atualizado)
├── schema-to-mcp.ts     # INALTERADO (Princípio I)
└── errors.ts            # INALTERADO (reutilização do envelope canônico; nenhum code novo)

examples/apollo-server/server.ts  # migra para criar o http.Server e passá-lo ao plugin
```

**Decisão de estrutura**: nenhuma criação/deleção de diretórios. A mudança é interna aos módulos `src/apollo/*` já existentes, preservando o layout documentado no AGENTS.md (exceto a atualização de conteúdo desse documento conforme o gate de documentação sincronizada).

## Rastreamento de Complexidade

*Nenhuma violação constitucional exige justificativa — tabela mantida vazia por decisão do gate acima.*

| Violação | Por que é necessário | Por que alternativa mais simples foi rejeitada |
|-----------|------------|-------------------------------------|
| (nenhuma) | — | — |
