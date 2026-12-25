# Especificação do Recurso: apolloMcpPlugin sobre http.Server Externo

**Funcionalidade**: `006-external-httpserver`

**Criada em**: 2026-12-25

**Status**: Rascunho revisado — esclarecimentos Q1 (remoção de `port`, opção C) e Q2 (drain gracioso, opção A) respondidos em 2026-12-25; sem marcadores pendentes, pronto para `/speckit.plan`

**Entrada**: Descrição do usuário: "substituir o port do apolloMcpPlugin por poder passar o pelo httpServer: http.Server"

## Clarifications

### Session 2026-12-25

- Q: Quando duas instâncias independentes do `apolloMcpPlugin` anexam ao mesmo `http.Server`, o que deve acontecer? → A: Opção A — rejeição de duplicatas: a segunda fábrica que tentar anexar um servidor que já tem `/mcp` anexado falha de forma determinística com erro canônico acionável (`SCHEMA_ERROR` apontando o conflito), abortando o startup do Apollo; nenhuma dupla execução e nenhuma ordem não-determinística de handlers.
- Q: Quando o Apollo chama `drainServer()` em um plugin no modo servidor-externo, o drain deve aguardar as requisições `POST /mcp` em voo? → A: Opção A — drain gracioso: `drainServer()` só resolve após todas as trocas `POST /mcp` aceitas e em voo serem concluídas; o plugin jamais aborta ou força encerramento de uma requisição aceita.

## Cenários de Usuário & Testes *(obrigatório)*

### História de Usuário 1 — Servir o endpoint MCP num servidor HTTP já existente (Prioridade: P1)

Como desenvolvedor que já possui um servidor HTTP em execução (ou prestes a fazer `listen` nele), quero passar esse servidor como opção do `apolloMcpPlugin`, para que as ferramentas e recursos derivados do schema fiquem disponíveis em `POST /mcp` **nesse mesmo servidor**, sem o plugin abrir/vincular uma porta própria.

**Por que esta prioridade**: é o valor central do pedido — elimina a necessidade de uma segunda porta dedicada para o MCP (o `port` dedicado deixa de existir) e o conflito de porta (`EADDRINUSE`) com outras instâncias, além de permitir hospedar MCP no mesmo endereço/host/TLS já configurado pelo chamador.

**Teste independente**: dá para testar sozinha — cria-se um `http.Server` próprio (sem bind feito pelo plugin), registra-se o plugin com ele, faz-se **uma** chamada de ferramenta via `POST /mcp` nesse servidor e a resposta prova que o MCP está servido onde o chamador escolheu. Entrega valor sozinho: MCP acessível no servidor do chamador.

**Cenários de Aceitação**:

1. **Dado** um `http.Server` criado pelo chamador, **Quando** ele for passado ao `apolloMcpPlugin` e uma requisição `POST /mcp` JSON-RPC válida for feita contra o endpoint, **Então** a ferramenta derivada do schema é executada e a resposta MCP padrão (stateless) é devolvida por esse mesmo servidor.
2. **Dado** um `http.Server` já com `listen` em porta/host escolhidos pelo chamador, **Quando** o plugin for registrado com ele, **Então** o plugin não chama `listen`, não escolhe porta e nenhuma nova conexão/vinculação é criada pelo plugin.
3. **Dado** uma fábrica chamada com um valor que não seja um servidor HTTP válido no campo `httpServer`, **Quando** a fábrica for invocada, **Então** ocorre falha síncrona com o envelope canônico existente (`SCHEMA_ERROR`, campo apontado), antes de qualquer efeito colateral.
4. **Dado** um servidor já com `/mcp` anexado por uma primeira instância do plugin, **Quando** uma segunda instância tentar anexar-se ao mesmo servidor no startup do Apollo, **Então** a segunda falha de forma determinística com erro canônico (`SCHEMA_ERROR` apontando o conflito), abortando seu startup sem dupla execução e sem ordem não-determinística de handlers.

---

### História de Usuário 2 — Rotas existentes do servidor não são interferidas (Prioridade: P1)

Como mantenedor de uma aplicação que já serve outras rotas no mesmo servidor HTTP, quero que anexar o MCP àquele servidor não altere comportamento nenhum das requisições que **não** visam `/mcp`.

**Por que esta prioridade**: sem essa garantia, anexar o plugin poderia sequestrar ou quebrar a API existente do chamador — o recurso seria inutilizável em produção real.

**Teste independente**: dá para testar sozinha — cria-se um servidor com um handler próprio (ex.: rota de teste que devolve texto), anexa-se o plugin e se verifica que: requisições a outras rotas seguem respondendo exatamente como antes; requisições a `/mcp` com métodos não suportados (`GET`/`DELETE`/outros) seguem seguindo as regras do contrato 004 (405), sem afetar o handler original para essas rotas fora de `/mcp`.

**Cenários de Aceitação**:

1. **Dado** um servidor com handler existente para uma rota qualquer, **Quando** o plugin estiver anexado e a rota for chamada, **Então** a resposta é idêntica à que o handler original produziria sem o plugin.
2. **Dado** o mesmo servidor com o plugin anexado, **Quando** uma requisição chegar a um caminho inexistente no formato esperado pelo contrato MCP (ex.: `/mcp/x`), **Então** a resposta segue as regras vigentes do contrato 004/005 para caminhos desconhecidos, sem interceptar nem suprimir o comportamento original quando houver handler.
3. **Dado** o plugin anexado com corpo JSON malformado em `POST /mcp`, **Quando** processado, **Então** a resposta é o erro estruturado canônico existente (mesmo comportamento do contrato 004), sem vazar internals.

---

### História de Usuário 3 — Ciclo de vida e propriedade do servidor permanecem com o chamador (Prioridade: P2)

Como desenvolvedor, quero que o plugin nunca faça `close`/encerramento ou vinculação de porta do servidor que **eu** forneci, para que eu controle totalmente o ciclo de vida dele (inclusive após o shutdown do Apollo Server).

**Por que esta prioridade**: protege contra encerramento abrupto de uma API inteira pelo simples shutdown do MCP; mantém a promessa "opt-in sem efeitos colaterais fora do escopo MCP" do 004.

**Teste independente**: dá para testar sozinha — registra-se o plugin com um servidor próprio, simula-se `drainServer()`/`serverWillStop()` e verifica-se que: o servidor continua vivo (responde requisições depois); trocas `POST /mcp` em voo no momento do drain são concluídas antes da promessa resolver; e chamadas repetidas dos handlers de shutdown não lançam erro. Nada disso depende de bind de porta.

**Cenários de Aceitação**:

1. **Dado** plugin registrado em modo servidor-externo com trocas `POST /mcp` aceitas e em voo, **Quando** os handlers de shutdown forem executados (uma ou várias vezes), **Então** o drain resolve somente após essas trocas concluírem — sem abortá-las — o servidor fornecido pelo chamador não é fechado/vinculado pelo plugin e as operações são idempotentes.
2. **Dado** schema inválido recebido no startup do Apollo com `httpServer` informado, **Quando** o startup for processado, **Então** a validação de schema rejeita o startup com diagnóstico canônico, exatamente como definido nas features 004/005 (nenhuma regra nova de schema→MCP).
3. **Dado** o recurso 005 (`context`) ativo junto com `httpServer`, **Quando** uma requisição MCP for aceita, **Então** a factory de contexto é computada da mesma forma (uma vez por requisição aceita, antes do transporte), sem qualquer mudança de comportamento respecto à feature 005.

---

### Casos de Borda

- O que acontece quando o `http.Server` fornecido **ainda não está em listen** no momento do registro/startup? (Premissa: o plugin apenas anexa o tratamento; o bind fica a cargo do chamador — comportamento documentado no plan, sem vinculação implícita.)
- O que acontece com quem ainda chama `apolloMcpPlugin({ port })` após esta feature? (`port` foi removido da superfície pública: uso tipado falha em compile-time; em JavaScript sem tipos, o campo explícito deve ser rejeitado de forma determinística com erro canônico acionável — nenhum fallback implícito que abra porta.)
- O que acontece quando o chamador fecha o servidor antes do shutdown do Apollo? (Plugin não deve lançar erro não-opaco; operação é no-op segura.)
- Como o sistema lida com múltiplas instâncias do plugin anexadas ao mesmo servidor? (Resolvido — ver FR-008: a segunda fábrica que tentar anexar um servidor já com `/mcp` anexado é rejeitada com erro canônico `SCHEMA_ERROR` apontando o conflito; nenhuma dupla execução, nenhuma regra implícita de roteamento por fábrica além do `/mcp` único.)

## Requisitos *(obrigatório)*

### Requisitos Funcionais

- **FR-001**: O sistema DEVE (MUST) exigir a opção `httpServer` nas opções do `apolloMcpPlugin`, tipada como servidor HTTP do Node, validada de forma síncrona no momento da chamada da fábrica; chamadas sem um servidor HTTP válido DEVEM falhar com o envelope canônico (`SCHEMA_ERROR`, campo apontado), sem criar listener dedicado.
- **FR-002**: Quando `httpServer` for fornecido, o endpoint MCP (`POST /mcp`) DEVE (MUST) ser servido nesse servidor, sem criação/vinculação de listener dedicado pelo plugin.
- **FR-003**: Requisições que não visem o endpoint MCP DEVEM (MUST) seguir sendo tratadas exatamente como antes do registro do plugin (pass-through integral ao comportamento existente do servidor fornecido).
- **FR-004**: O comportamento do endpoint `/mcp` DEVE (MUST) permanecer idêntico ao contrato vigente das features 004/005, sem qualquer regra nova de MCP: mesmo mapeamento schema→MCP, mesmas guardas de rota/método (POST apenas; GET/DELETE → 405), mesmo envelope canônico de erros e mesmo suporte à opção `context` computada uma vez por requisição aceita.
- **FR-005**: O plugin NUNCA DEVE (MUST NOT) vincular (`listen`) nem encerrar (`close`) um servidor fornecido pelo chamador; os handlers de shutdown DEVEM (MUST) ser idempotentes e seguros no modo externo. `drainServer()` segue semântica graciosa: resolve somente após concluir as trocas `POST /mcp` já aceitas e em voo, sem jamais abortar ou forçar o encerramento de uma requisição aceita pelo plugin (decisão Q2=opção A da sessão 2026-12-25).
- **FR-006**: O sistema DEVE (MUST) remover a opção `port` da superfície pública de `ApolloMcpPluginOptions` (e do conjunto resolvido), sem fallback implícito que abra/vincule porta: nenhum caminho do produto pode mais criar listener dedicado vinculado a uma porta. Uso explícito do campo removido em JavaScript deve ser rejeitado deterministicamente com erro canônico acionável (`SCHEMA_ERROR`, campo `port`). Decisão Q1=opção C — mudança incompatível publicada como escopo **MAJOR**, exigindo nota de migração e atualização da documentação sincronizada.
- **FR-007**: Valores inválidos em qualquer option DEVEM (MUST) falhar com o envelope canônico existente (`SCHEMA_ERROR`, campo apontado), sem novos codes e sem vazar detalhes internos — mesma política do 004/005.
- **FR-008**: Quando um servidor já tiver o endpoint MCP anexado por outra instância do plugin, uma segunda fábrica NÃO DEVE (MUST NOT) anexá-lo: a tentativa deve falhar de forma determinística com erro canônico acionável (`SCHEMA_ERROR` apontando o conflito), abortando o startup dessa instância — sem dupla execução de requisições `POST /mcp`, sem ordem não-determinística de handlers e sem regras implícitas de roteamento.

### Entidades-Chave *(incluir se o recurso envolve dados)*

- **Opção `httpServer`**: opção obrigatória de `ApolloMcpPluginOptions`; referencia um servidor HTTP fornecido pelo chamador (entidade mutável, pertencente ao chamador — o plugin apenas consome). Substitui a opção `port`, removida (Q1=opção C).
- **Opção `port`**: removida da superfície pública deste recurso; nenhum modo dedicado com bind de porta permanece no produto após a feature.
- **Options resolvidas**: snapshot congelado após defaults/validação, consumidas pelo listener/plugin — passam a carregar apenas `serverName`, `serverVersion` e `context` (sem mais `port` nem modo de serviço).

## Critérios de Êxito *(obrigatório)*

### Resultados Mensuráveis

- **SC-001**: 100% do tráfego MCP é servido pelo servidor fornecido pelo chamador — nenhuma porta adicional precisa ser aberta para o MCP (o próprio `port` dedicado deixa de existir).
- **SC-002**: 100% das requisições a rotas não-MCP no mesmo servidor mantêm resposta idêntica antes e depois do registro do plugin (verificada por testes de contrato).
- **SC-003**: Configurações inválidas falham em 100% dos casos de forma síncrona na fábrica, com mensagem canônica acionável — sem efeitos colaterais antes da falha e sem qualquer erro de vinculação de porta (o plugin nunca vincula nem fecha portas).
- **SC-004**: Integrações que ainda usam a interface antiga com listener dedicado são rejeitadas de forma determinística e síncrona na fábrica, com mensagem canônica acionável; 100% das integrações, testes e exemplos existentes do repositório são migrados para o modo servidor-externo no mesmo incremento, mantendo a suíte verde com a cobertura mínima vigente (≥95%).

## Premissas

- O tipo aceito é o servidor HTTP padrão do Node (`http.Server`, CommonJS) — o escopo atual do projeto já opera em `node:http` puro; frameworks de servidor não fazem parte deste incremento (YAGNI).
- É responsabilidade do chamador colocar o servidor para ouvir (`listen`) e definir porta/host/TLS; o plugin nunca vincula nem fecha portas — esta é a única forma de servir o MCP após esta feature.
- Nenhuma regra nova de schema→MCP é introduzida: toda a derivação continua sendo a única existente (constituição, Princípio I) — este recurso altera apenas **onde** o transporte HTTP é servido.
- Nomes de ferramentas/recursos publicados permanecem inalterados (constituição).
- Documentação sincronizada com o repositório (`AGENTS.md`/`README.md`) conforme a constituição: a remoção de `port`, a obrigatoriedade de `httpServer` e as notas de migração (escopo MAJOR) devem ser refletidas quando fizer sentido para esses documentos.
- O chamador é dono do ciclo de vida do servidor: se o servidor for fechado antes do shutdown do Apollo, as operações do plugin são no-op seguras (sem erro não-opaco).
