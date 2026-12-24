# Especificação do Recurso: Contexto de Requisição no apolloMcpPlugin

**Funcionalidade**: `005-apollo-plugin-context`

**Criada em**: 2026-12-24

**Status**: Rascunho revisado — esclarecimentos Q1/Q2 respondidos (2026-12-24), pronto para `/speckit.plan`

**Entrada**: Descrição do usuário: "no apolloMcpPlugin deverá ter nas opções um item opcional chamado context, que deverá funcionar igual ao context da função expressMiddleware" (referência: https://www.apollographql.com/docs/apollo-server/api/express-middleware.md)

## Cenários de Usuário & Testes *(obrigatório)*

### História de Usuário 1 — Injetar dados da requisição nas ferramentas derivadas do schema (Prioridade: P1)

Como desenvolvedor que integra o `apolloMcpPlugin` em uma aplicação Apollo Server, eu quero fornecer na fábrica uma opção opcional chamada `context`, uma função que recebe a requisição HTTP recebida e devolve um valor de contexto. Esse valor deve ficar disponível como contexto GraphQL para os resolvers dos campos durante a execução das ferramentas derivadas do schema — exatamente como o `expressMiddleware` do Apollo Server faz com seus resolvers (sem precisar de nenhum "encanamento" adicional).

**Por que esta prioridade**: é o valor central do recurso; permite que integradores passem dados por requisição (identidade, tenant, id da requisição) para a lógica de resolver sem duplicar configuração do plugin.

**Teste independente**: dá para testar sozinha — registra-se o plugin com um schema mínimo cujos resolvers leiam o contexto e se faz **uma** chamada de ferramenta pelo endpoint MCP; a resposta prova que o valor calculado chegou ao resolver. Entrega valor sozinho: ferramentas passando a ver o contexto da requisição.

**Cenários de Aceitação**:

1. **Dado** um plugin registrado com `context` retornando um objeto derivado dos cabeçalhos da requisição, **Quando** um cliente MCP chama uma ferramenta derivada de query do schema, **Então** a resposta reflete a lógica do resolver que leu esse contexto (ex.: o valor dos cabeçalhos aparece no resultado).
2. **Dado** um plugin registrado **sem** a opção `context`, **Quando** as mesmas chamadas são feitas, **Então** o comportamento é idêntico ao atual (nenhuma regressão em ferramentas/resources existentes).

---

### História de Usuário 2 — Mesmo contexto também nas leituras de resources (Prioridade: P2)

Como desenvolvedor, eu quero que as leituras de resources servidas pelo endpoint MCP (leitura e enumeração via execução GraphQL sobre o schema) recebam o mesmo valor de contexto calculado para a troca em questão — de modo que resolvers atrás de um resource se comportem exatamente como sob `expressMiddleware`.

**Por que esta prioridade**: completa a paridade com o comportamento documentado do `context` (compartilhado por todas as operações da requisição), mas o recurso funciona mesmo sem ela; cada história entrega valor isolada.

**Teste independente**: testável sozinha com um schema que possua query de coleção heurística e um resolver que leia contexto; lista-se o resource por cliente MCP e observa-se o efeito do contexto na execução.

**Cenários de Aceitação**:

1. **Dado** um plugin registrado com `context` e um schema cujos resources são lidos via execução GraphQL, **Quando** o cliente lista ou lê o resource, **Então** a execução observou o mesmo valor de contexto (evidenciado por testes).
2. **Dado** duas requisições MCP simultâneas com cabeçalhos diferentes, **Quando** ambas processam ferramentas/resources, **Então** cada uma usa exclusivamente o seu próprio contexto computado (sem vazamento cruzado entre requisições).

---

### História de Usuário 3 — Rejeição cedo e sem vazamento (Prioridade: P3)

Como mantenedor, eu quero que valores inválidos para `context` sejam rejeitados na hora da criação do plugin com o envelope de erro canônico do projeto apontando o campo, e que qualquer falha dentro da função `context` chegue ao cliente MCP como erro estruturado — nunca vazando stack traces, internals ou o conteúdo do contexto em logs nem em mensagens visíveis ao cliente.

**Por que esta prioridade**: proteção defensiva; o recurso principal já funciona sem ela, mas sem ela o contrato de erros (constituição II) fica incompleto.

**Teste independente**: testável sozinha — chama-se a fábrica com `context` não-funcional e observa-se a exceção canônica antes de qualquer efeito de rede; simula-se factory que lança erro contendo dado sensível e verifica-se que o cliente vê apenas mensagem genérica estruturada.

**Cenários de Aceitação**:

1. **Dado** opções com `context: 'não-é-uma-função'`, **Quando** `apolloMcpPlugin(...)` é chamado, **Então** lança erro canônico apontando o campo `context` — síncrono e antes de abrir listener/qualquer efeito de rede.
2. **Dado** uma função `context` que lança erro contendo texto sensível, **Quando** a ferramenta correspondente é executada, **Então** o cliente MCP recebe apenas erro estruturado genérico (sem stack trace, internals ou conteúdo do contexto), e nada disso aparece em logs.

---

### Casos de Borda

- `context` ausente → comportamento exatamente igual ao estado atual (retrocompatibilidade total; mudança não-incompatível).
- Função `context` que devolve `undefined`/`null` → equivalente a não ter contexto (mesma regra dos valores "ausentes").
- Requisições concorrentes com cabeçalhos diferentes → cada requisição computa e usa o seu próprio contexto (testável com N requisições paralelas).
- Factory que rejeita/lança de forma assíncrona → erro estruturado, sem retry silencioso e sem vazamento.
- Conteúdo do contexto grande ou sensível (tokens) → nunca vai para log nem para mensagens visíveis ao cliente.

## Requisitos *(obrigatório)*

### Requisitos Funcionais

- **FR-001**: O `apolloMcpPlugin` DEVE (MUST) aceitar um item opcional chamado `context` em suas opções; quando ausente, o comportamento existente deve ser preservado exatamente (nenhuma regressão).
- **FR-002**: Quando `context` for fornecido, ele DEVE (MUST) ser uma função computada **uma vez por requisição HTTP recebida no endpoint `/mcp`** (decisão Q1 — semântica literal do `expressMiddleware`: um POST, um valor), com o resultado disponível como contexto GraphQL para todos os resolvers de campos executados durante o processamento dessa requisição. Não deve ser recomputado a cada operação individual dentro da mesma troca.
- **FR-003**: O valor calculado DEVE (MUST) aplicar-se também às execuções GraphQL disparadas pelas leituras/enumerações de resources servidas por este plugin, com a mesma semântica do `expressMiddleware` ("objeto que todos os resolvers compartilham durante a execução da operação").
- **FR-004**: Se `context` for fornecido e não for uma função, o plugin DEVE (MUST) rejeitá-lo de forma síncrona no momento da chamada da fábrica, com o envelope de erro canônico do projeto apontando o campo `context` — sem abrir listener nem qualquer outro efeito colateral.
- **FR-005**: Falhas na execução da função `context` DEVEM (MUST) produzir erro estruturado legível, sem stack traces, internals ou conteúdo do contexto visíveis ao cliente MCP; valores de contexto NUNCA devem ser gravados em logs (regra de segredos da constituição e Princípio II).
- **FR-006**: Os nomes públicos de ferramentas/resources publicados pelo plugin DEVEM (MUST) permanecer inalterados — esta é uma mudança retrocompatível (novo item opcional), não uma alteração incompatível.
- **FR-007**: O recurso DEVE (MUST) preservar o contrato estrutural vigente: nenhuma importação de `@apollo/server` em `src/` (nem valor nem tipo) e cobertura mínima de 95% mantida por testes escritos antes da implementação (TDD — Princípio III).

Os dois pontos ambíguos identificados na primeira versão (Q1 — granularidade do ciclo de vida; Q2 — forma do argumento da factory) foram resolvidos em 2026-12-24 com as decisões A/A registradas acima e na Premissa.

### Entidades-Chave *(incluir se o recurso envolve dados)*

- **ContextFactory**: a função opcional fornecida pelo integrador; recebe **o objeto HTTP bruto recebido pelo endpoint do listener** (decisão Q2 — máxima fidelidade ao `expressMiddleware`, onde o factory lê `req.headers`) e devolve um valor de contexto arbitrário (objeto ou primitivo). É a única entidade pública nova introduzida.
- **Requisição recebida no endpoint MCP**: a mensagem HTTP que dispara o processamento de ferramenta/resource; é a fonte de informação para a ContextFactory (não é persistida nem replicada).
- **Opções resolvidas do plugin**: o conjunto atual (`port`, `serverName`, `serverVersion`) passa a carregar internamente também a referência opcional à ContextFactory — formato interno definido na fase de planejamento.

## Critérios de Êxito *(obrigatório)*

### Resultados Mensuráveis

- **SC-001**: 100% das integrações que declaram `context` veem o valor computado disponível aos resolvers em toda execução de ferramenta, sem nenhum encanamento adicional por parte do integrador.
- **SC-002**: zero mudanças de comportamento para consumidores que não declaram `context`: todos os testes e exemplos existentes passam sem modificação.
- **SC-003**: 100% dos valores inválidos de `context` são rejeitados no instante da criação do plugin (antes de qualquer efeito de rede), usando o envelope canônico único do projeto.
- **SC-004**: 0 ocorrências de conteúdo do contexto aparecendo em logs ou em mensagens visíveis ao cliente MCP (verificado por testes automatizados).
- **SC-005**: requisições concorrentes nunca cruzam contextos — cada uma vê apenas o seu próprio valor computado (verificado com teste de N requisições paralelas com cabeçalhos distintos).

## Premissas

- Público-alvo: desenvolvedores que registram o plugin em aplicações Apollo Server; clientes MCP finais não interagem diretamente com `context`.
- A referência "igual ao context da função expressMiddleware" foi conferida na documentação oficial do Apollo (2026-12): o item é uma opção de inicialização assíncrona `(req, res) => objeto`, computado por requisição e compartilhado pelos resolvers durante a execução da operação. Este recurso traduz esse contrato para o endpoint MCP dedicado deste plugin.
- Escopo limitado ao `apolloMcpPlugin` (recorte explícito do usuário); o uso autônomo de `schemaToMcp()` permanece inalterado nesta feature (YAGNI) — extensão posterior pode ser nova feature se desejada.
- Suporte a factory assíncrono: funções `context` que devolvem Promise devem ter o resultado aguardado antes de executar resolvers (espelhando o comportamento documentado do expressMiddleware, que é um initialization function assíncrona). Registrado como premissa, não como aberto.
- Decisões de esclarecimento (2026-12-24): Q1 = A (`context` computado uma vez por requisição HTTP em `/mcp`, compartilhado pela troca — FR-002); Q2 = A (factory recebe o objeto HTTP bruto do listener — Entidades-Chave).
- Sem novas dependências externas; runtime Node.js CommonJS atual preservado.
