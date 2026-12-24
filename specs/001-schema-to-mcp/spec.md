# Especificação do Recurso: Bridge GraphQL → MCP (`schemaToMcp`)

**Branch da Funcionalidade**: `001-schema-to-mcp`

**Criada em**: 2026-12-24

**Status**: Rascunho

**Entrada**: Descrição do usuário: "Desenvolver uma biblioteca TypeScript chamada `graphql-schema-to-mcp` que converte automaticamente um schema GraphQL em recursos/tools de um servidor MCP (Model Context Protocol), registrando dinamicamente tipos e operações via API oficial do MCP SDK, sem declaração manual. Função principal `schemaToMcp({ schema, mcpServer })`, compatível com transporte streamable HTTP stateless, inspirada no mapeamento type→JSON Schema do pacote `graphql-2-json-schema`."

## Cenários de Usuário & Testes *(obrigatório)*

### História de Usuário 1 - Expor um schema GraphQL existente como servidor MCP sem trabalho manual (Prioridade: P1)

Como desenvolvedor de um serviço que já possui uma API GraphQL, quero registrar meu schema em um servidor MCP com uma única chamada de biblioteca e não quero ter que escrever manualmente cada resource/tool para cada query, mutation ou tipo. Ao iniciar o servidor, todos os recursos descobertos pelo cliente MCP (listagem e acesso a URIs) incluem automaticamente as operações do schema.

**Por que esta prioridade**: É o propósito central da biblioteca — sem este fluxo mínimo, nenhum valor é entregue ao usuário final. Todo o restante da funcionalidade existe para atender este caso.

**Teste independente**: Pode ser totalmente testado com um schema GraphQL fictício simples (ex.: uma `Query` e uma `Mutation`), chamando a função de registro uma única vez e verificando que as operações esperadas aparecem na listagem do servidor MCP — sem precisar de nenhum outro recurso da biblioteca.

**Cenários de Aceitação**:

1. **Dado** um schema GraphQL válido com ao menos uma query e uma mutation, **Quando** a função principal de registro for executada contra um servidor MCP, **Então** as operações devem aparecer como recursos/ferramentas descobertos pelo cliente MCP com nomes estáveis derivados do schema.
2. **Dado** o mesmo schema com descrições (`description`) declaradas nos campos e argumentos, **Quando** o cliente MCP descobrir os recursos, **Então** cada recurso deve apresentar a descrição correspondente preservada do schema.
3. **Dado** um argumento de operação marcado como obrigatório no GraphQL, **Quando** o cliente MCP inspecionar o resource/tool gerado, **Então** a entrada desse argumento deve ser marcada como obrigatória na validação; opcionais permanecem opcionais.

---

### História de Usuário 2 - Consumir tipos complexos do schema via URIs parametrizadas (Prioridade: P2)

Como cliente MCP (ex.: um agente LLM), quero descobrir e acessar objetos individuais do meu schema GraphQL por URI (por exemplo, buscar um recurso específico pelo identificador), para que eu possa navegar pelos dados expostos sem precisar invocar queries genéricas.

**Por que esta prioridade**: A navegação por recursos é um recurso diferenciado do protocolo MCP além da simples execução de operações, e aumenta o valor entregue ao cliente; depende do P1 (registro básico) mas é testável separadamente uma vez que ele exista.

**Teste independente**: Testável com um schema que possua tipos com campos identificáveis (`id`) — verificar que URIs parametrizadas são geradas para os recursos cujo mapeamento faz sentido, e que consultar uma URI específica retorna apenas aquele recurso.

**Cenários de Aceitação**:

1. **Dado** um tipo GraphQL contendo um campo de identificador único, **Quando** o registro for executado, **Então** devem ser gerados templates de resource com URIs parametrizadas para acesso ao item individual.
2. **Dado** uma union/interface do schema, **Quando** o cliente MCP descobrir os recursos, **Então** a representação deve indicar as implementações/concretos possíveis de forma compreensível.

---

### História de Usuário 3 - Falhar com mensagens claras ao encontrar erros de validação ou esquema inválido (Prioridade: P3)

Como desenvolvedor, quando eu passar um schema malformado ou enviar uma entrada que não atenda aos tipos esperados, quero receber erros estruturados e legíveis — nunca stack traces, credenciais ou detalhes internos vazando para o cliente MCP.

**Por que esta prioridade**: A confiabilidade e a segurança da integração são essenciais para adoção em produção, mas o fluxo central (P1) deve ser validado primeiro; é a camada de endurecimento do produto.

**Teste independente**: Testável isoladamente chamando a função com entradas inválidas e verificando o formato da mensagem de erro retornada/propagada ao cliente MCP.

**Cenários de Aceitação**:

1. **Dado** uma entrada fornecida pelo cliente que não passa na validação dos tipos GraphQL correspondentes, **Quando** a operação for processada, **Então** um erro estruturado e legível deve ser retornado, sem stack trace nem dados sensíveis.
2. **Dado** um schema com operações que falharem na execução (ex.: resolver ausente/erro), **Quando** o cliente invocar a ferramenta, **Então** o erro de execução deve ser propagado de forma estruturada conforme o protocolo MCP.

---

### Casos de Borda

- O que acontece quando o schema GraphQL não possui queries ou mutations (apenas types)?
- Como o sistema lida com listas aninhadas (lista de listas) e valores default declarados em input types?
- O que acontece quando dois recursos gerados colidirem no nome/mostrador do resource template?
- Como o sistema se comporta com um schema vazio ou apenas com tipos sem operações raiz?
- O que acontece quando o servidor MCP recebe uma requisição em modo stateless após reconexões repetidas (cada request cria novo transport)?

## Requisitos *(obrigatório)*

### Requisitos Funcionais

- **FR-001**: A biblioteca DEVE (MUST) expor uma função principal única que, dado um schema GraphQL e uma instância de servidor MCP, registre automaticamente os recursos/ferramentas derivados do schema sem requerimento de declaração manual.
- **FR-002**: O sistema DEVE (MUST) mapear cada operação do schema (queries e mutations) para um recurso/ferramenta MCP descoberto pelo cliente, com nome determinístico e estável derivado da definição GraphQL.
- **FR-003**: O sistema DEVE (MUST) preservar descrições (`description`) e valores default declarados no schema GraphQL nos recursos gerados quando existirem.
- **FR-004**: O sistema DEVE (MUST) validar entradas de cada ferramenta conforme os tipos GraphQL correspondentes, distinguindo argumentos obrigatórios de opcionais, listas, nulabilidade e input types com defaults.
- **FR-005**: O sistema DEVE (MUST) gerar representações para enums, unions/interfaces e input types do schema, incluindo casos em que unions/interfaces não são totalmente resolvidas no registro.
- **FR-006**: O sistema DEVE (MUST) gerar templates de recurso com URIs parametrizadas sempre que o mapeamento documentado identificar elementos individuais acessíveis por identificador no schema (ex.: campos `id`), conforme a regra de mapeamento registrada na documentação do projeto.
- **FR-007**: A biblioteca DEVE (MUST) funcionar corretamente em modo stateless: cada requisição MCP independente deve ser processada sem dependência de sessões persistentes.
- **FR-008**: O sistema DEVE (MUST) retornar erros estruturados e legíveis ao cliente MCP para entradas inválidas ou falhas de execução, sem vazar stack traces, credenciais ou dados internos sensíveis.
- **FR-009**: A biblioteca DEVE (MUST) documentar o mapeamento schema→MCP (tipos GraphQL mapeados, regras de nomeação e URIs geradas) para auditabilidade conforme a constituição do projeto.
- **FR-010**: A biblioteca DEVE (MUST) ser distribuída em formato CommonJS (`"type": "commonjs"`), alinhada ao `package.json` atual e à constituição; sintaxes ESM citadas no prompt original são tratadas como ilustrativas e a convenção do repositório prevalece.

### Entidades-Chave *(incluir se o recurso envolve dados)*

- **Schema GraphQL**: Representa a fonte de verdade — tipos, campos, argumentos, enums, unions/interfaces e input types; atributos relevantes: nome, descrição, nulabilidade, obrigatoriedade de argumentos, valores default.
- **Recurso MCP (Resource/ResourceTemplate)**: Artefato gerado a partir de elementos do schema; atributos: identificador/nome, URI (fixa ou parametrizada), descrição, esquema de entrada validável.
- **Registro de mapeamento**: Relação determinística entre cada elemento do schema e o(s) recurso(s)/ferramenta(s) MCP correspondentes — base para auditabilidade e testes de contrato.

## Critérios de Êxito *(obrigatório)*

### Resultados Mensuráveis

- **SC-001**: 100% das queries e mutations declaradas no schema devem aparecer como recursos/ferramentas descobertos pelo cliente MCP após uma única execução da função principal, sem configuração manual.
- **SC-002**: Um desenvolvedor deve ser capaz de expor seu primeiro schema GraphQL funcional em menos de 15 minutos usando a biblioteca com o servidor Express de exemplo incluído (incluindo leitura do README e cópia do boilerplate).
- **SC-003**: Em validações automatizadas, 0% das entradas inválidas devem resultar em vazamento de stack trace ou dados sensíveis ao cliente MCP; todas devem produzir erros estruturados identificáveis.
- **SC-004**: O servidor deve processar corretamente pelo menos 50 requisições MCP sequenciais consecutivas em modo stateless (sem sessões persistentes) sem falha de processamento ou colisão de identificadores entre clientes distintos.
- **SC-005**: A suíte de testes do projeto deve atingir as metas de cobertura globais definidas no repositório (95% statements/branches/functions/lines), refletindo o ciclo TDD exigido pela constituição.

## Premissas

- O público-alvo são desenvolvedores Node.js que já possuem APIs GraphQL e querem expô-las via MCP; não há usuário final "de negócio" intermediário — o consumidor direto é o cliente/agente MCP.
- A API do servidor MCP adotada é a oficial do SDK `@modelcontextprotocol/sdk` (já presente no repositório), usando `McpServer`, `registerResource`/templates e transporte streamable HTTP.
- Validação de entradas usa um mecanismo de schema de validação maduro (zod, conforme stack sugerida no prompt) derivado dos tipos GraphQL; nenhuma dependência será adicionada sem papel claro no fluxo principal (Princípio IV da constituição).
- Suporte móvel, autenticação própria do servidor MCP e persistência de dados próprios estão fora do escopo desta v1 — o escopo é estritamente o bridge schema→recursos.
- Exemplos incluídos: README com uso e um servidor Express completo funcional em modo stateless (`sessionIdGenerator: undefined`, `enableJsonResponse: true`).
- O mapeamento inspirado no `graphql-2-json-schema` (charlypoly) é usado como referência de estratégia de travessia do schema, não como dependência direta.
