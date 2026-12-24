# Especificação do Recurso: Integração Apollo Server como plugin

**Branch da Funcionalidade**: `004-apollo-server-plugin` (sem hook de branch configurado; usar a branch atual do repositório)

**Criada em**: 2026-12-24

**Status**: Rascunho

**Entrada**: Descrição do usuário: "integrar-se ao apollo-graphql como um plugin https://www.apollographql.com/docs/apollo-server/integrations/plugins.md"

## Cenários de Usuário & Testes *(obrigatório)*

### História de Usuário 1 - Consumidor Apollo Server expõe tools/resources MCP do próprio schema (Prioridade: P1)

Como mantenedor de uma aplicação que roda um servidor GraphQL com Apollo Server, quero registrar a integração `graphql-schema-to-mcp` como um plugin padrão do Apollo e receber imediatamente as ferramentas e recursos MCP derivadas do mesmo schema que o meu servidor GraphQL já serve. Não quero escrever código próprio de transporte nem duplicar o mapeamento schema→MCP: o Apollo deve continuar operando exatamente como antes, e os clientes MCP devem conseguir descobrir e chamar as tools/resources com os mesmos nomes, descrições e validações de entrada que a biblioteca entrega fora do Apollo.

**Por que esta prioridade**: É o valor central da feature — sem ela, cada consumidor Apollo teria que montar manualmente uma ponte MCP paralela (transporte, registro, validação), reinventando exatamente o que a biblioteca já resolve. A história é testável isoladamente: um servidor Apollo com um schema fictício simples e o plugin registrado basta para verificar descoberta e execução das tools.

**Teste independente**: Pode ser testada isoladamente iniciando um Apollo Server com `typeDefs` de um schema fictício (uma `Query` e uma `Mutation`) + o plugin configurado, e verificando que um cliente MCP consegue listar as tools/resources e executar uma operação com entrada válida e inválida — sem depender de nenhum outro componente da biblioteca além do próprio adaptador.

**Cenários de Aceitação**:

1. **Dado** um Apollo Server iniciado com schema válido e o plugin registrado, **Quando** um cliente MCP conectar-se e pedir a lista de tools/resources, **Então** as ferramentas e recursos expostos devem corresponder exatamente ao mapeamento que a biblioteca gera para aquele mesmo schema fora do Apollo (mesmos nomes, descrições e contratos de entrada).
2. **Dado** o mesmo schema servido pelo Apollo com o plugin, **Quando** uma tool for chamada com entrada válida, **Então** a resposta deve seguir o formato padrão esperado pelo protocolo MCP, sem vazamento de detalhes internos do Apollo ou da aplicação hospedeira.
3. **Dado** uma chamada de tool com entrada inválida (tipo ausente, formato errado), **Quando** a validação falhar, **Então** o erro deve ser estruturado e legível ao cliente, sem stack traces nem dados sensíveis, como já exigido pelo projeto.

---

### História de Usuário 2 - Ciclo de vida do Apollo: iniciar e parar sem vazamento de recursos (Prioridade: P2)

Como consumidor Apollo Server, quero que a integração participe corretamente do ciclo de vida do servidor (inicialização e desligamento) por meio dos eventos padrão de plugin, pois não quero processos pendurados, conexões MCP órfãs nem estado corrompido entre restarts. Quando o servidor Apollo desligar, tudo o que a integração abriu deve ser encerrado; quando falhar na inicialização (schema inválido, configuração impossibilitada), o erro deve comunicar claramente o problema sem quebrar de forma opaca o startup do Apollo.

**Por que esta prioridade**: Um plugin mal integrado ao ciclo de vida é silenciosamente perigoso em produção (recursos vazados no shutdown, falhas tardias); a feature só cumpre sua promessa se for um cidadão de primeira classe no modelo de plugins do Apollo, e não um hack sobre o transporte HTTP existente.

**Teste independente**: Pode ser testada isoladamente iniciando e desligando um Apollo Server com o plugin registrado (inclusive com schema inválido para exercitar a falha), verificando que os recursos abertos são liberados no desligamento e que erros de configuração aparecem como mensagens estruturadas e compreensíveis — sem precisar de clientes MCP conectados.

**Cenários de Aceitação**:

1. **Dado** o Apollo Server desligando após ter sido iniciado com o plugin, **Quando** o shutdown completar, **Então** todos os recursos abertos pela integração devem estar liberados e nenhuma operação posterior deve ser aceita silenciosamente.
2. **Dado** um schema inválido ou configuração de plugin inviável no startup, **Quando** o Apollo for iniciado, **Então** a falha deve ser comunicada com uma mensagem estruturada que identifique a causa sem expor stack traces ao cliente externo.
3. **Dado** o mesmo Apollo reiniciado várias vezes em sequência com o plugin, **Quando** cada inicialização completar, **Então** o estado descoberto (tools/resources) deve ser idêntico entre as execuções (sem acúmulo ou duplicação).

---

### História de Usuário 3 - Consumidores sem Apollo não são afetados (opt-in, zero breaking change) (Prioridade: P3)

Como consumidor atual da biblioteca que NÃO usa Apollo Server, quero continuar usando a biblioteca exatamente como hoje (stdio, transporte HTTP próprio), e como mantenedor quero que a integração Apollo seja um aditivo isolado — nenhuma dependência ou comportamento novo pode vazar para quem não opta por ela. A superfície pública da biblioteca (`schemaToMcp` e tipos associados) deve permanecer estável; a integração Apollo é um módulo adicional com suas próprias opções documentadas.

**Por que esta prioridade**: Protege a base atual de usuários e honra as regras vigentes do projeto (nomes públicos estáveis = MAJOR; YAGNI; dependências mínimas). É o menor escopo possível e entrega segurança de adoção, mas não o valor primário da feature.

**Teste independente**: Pode ser testada isoladamente executando a suíte existente da biblioteca sem instalar/ativar qualquer coisa Apollo: todos os testes atuais devem passar inalterados, e nenhum consumidor que não registre o plugin deve observar dependências ou mudanças novas.

**Cenários de Aceitação**:

1. **Dado** um projeto consumidor sem Apollo Server, **Quando** atualizar para a versão da biblioteca com esta feature, **Então** a API pública existente e o comportamento devem permanecer idênticos (nenhuma ferramenta/recurso renomeada ou removida).
2. **Dado** a estrutura do pacote após a feature, **Quando** inspecionada sem ativar a integração Apollo, **Então** nenhum comportamento novo deve ser carregado nem nenhuma dependência Apollo deve se tornar obrigatória para usar a biblioteca.

---

### Casos de Borda

- O que acontece quando o schema GraphQL já está em memória no Apollo (carregado via `typeDefs` vs. arquivo)? A integração deve funcionar nos dois modos, sem exigir formato específico de carregamento.
- Como o sistema lida com plugin registrado mais de uma vez na mesma instância do Apollo? Deve ser seguro (sem duplicação de tools) ou reportar claramente.
- O que acontece quando a versão do `graphql` instalada pelo consumidor divergir da esperada pela biblioteca (ex.: séries distintas dentro da faixa suportada)? A integração deve falhar com diagnóstico claro em vez de erro opaco, coerente com as regras de compatibilidade vigentes no projeto.
- Como o sistema lida com mudanças de schema após o startup (hot reload / reconfiguração)? Fora do escopo mínimo desta feature: documentar explicitamente que a integração reflete o schema definido na inicialização do servidor Apollo.
- O que acontece quando dois plugins distintos abrem transportes MCP concorrentes? Cada um deve manter seu próprio ciclo de vida isolado.

## Requisitos *(obrigatório)*

### Requisitos Funcionais

- **FR-001**: A biblioteca DEVE (MUST) oferecer uma integração registrável como plugin no Apollo Server, seguindo o modelo padrão de plugins do Apollo (fábrica que aceita opções e retorna objeto com eventos de ciclo de vida), conforme a documentação oficial referida na entrada.
- **FR-002**: A integração DEVE (MUST) expor as tools e recursos MCP derivadas do schema GraphQL configurado no Apollo Server, com mapeamento idêntico ao gerado pela biblioteca fora do Apollo (mesmos nomes, descrições e validações de entrada — regra de rastreabilidade schema→MCP do projeto).
- **FR-003**: A integração DEVE (MUST) participar do ciclo de vida do Apollo Server: inicializar seus recursos no startup e liberá-los todos no desligamento, sem vazamentos e sem duplicação em reinicializações sucessivas.
- **FR-004**: Falhas de configuração ou schema inválido DEVEM (MUST) produzir erros estruturados e compreensíveis ao consumidor, sem stack traces nem dados sensíveis expostos a clientes externos (conformidade com o princípio II do projeto).
- **FR-005**: A integração DEVE ser estritamente opt-in: nenhum consumidor que não a registre pode ter comportamento novo ou dependência Apollo obrigatória; nenhuma tool/recurso pública existente pode ser renomeada ou removida por causa dela.
- **FR-006**: A superfície pública da biblioteca DEVE (MUST) continuar estável: `schemaToMcp` e seus tipos mantêm assinatura atual; a integração Apollo é adicional, com suas próprias opções mínimas documentadas (ex.: transporte/endpoints expostos).
- **FR-007**: A feature DEVE (MUST) incluir um exemplo executável de integração Apollo Server (padrão já existente no repositório para outros transportes) e documentação de uso com as opções disponíveis.
- **FR-008**: A suíte automatizada DEVE (MUST) cobrir a integração seguindo TDD (princípio III), mantendo o padrão mínimo de cobertura vigente do projeto, incluindo os cenários de ciclo de vida da História 2 e a inexistência de efeitos colaterais para consumidores sem Apollo (História 3).

### Entidades-Chave *(incluir se o recurso envolve dados)*

- **Configuração do plugin**: Opções mínimas passadas pela fábrica ao consumidor Apollo (ex.: como os clientes MCP se conectam/qual transporte expor, nomes de endpoints); determina o que será aberto no startup.
- **Schema GraphQL hospedado**: Fonte de verdade dos artefatos MCP expostos pela integração; pode ser fornecido via `typeDefs`, arquivo ou objeto de schema já resolvido pelo Apollo — a feature não impõe formato único.
- **Registro de resources abertos**: Estado acumulado durante o ciclo de vida da instância do Apollo (transportes/serializadores iniciados), necessário para garantir liberação completa no desligamento (FR-003).

## Critérios de Êxito *(obrigatório)*

### Resultados Mensuráveis

- **SC-001**: 100% das tools/resources geradas por um mesmo schema são expostas com sucesso via integração Apollo, verificadas por descoberta completa em cliente MCP (paridade 1:1 com a biblioteca standalone para o mesmo schema).
- **SC-002**: Um consumidor Apollo conclui a integração e tem as primeiras tools MCP utilizáveis em menos de 5 minutos seguindo apenas a documentação fornecida (medido pelo exemplo executável da FR-007 sem passos extras).
- **SC-003**: Após 10 ciclos sucessivos de startup/shutdown do Apollo com o plugin registrado, 100% dos recursos abertos estão liberados no final de cada ciclo (zero vazamentos observáveis) e as tools descobertas permanecem idênticas entre ciclos.
- **SC-004**: Em chamadas malformadas (entrada inválida), 100% das respostas ao cliente contêm erros estruturados sem stack traces ou dados internos, verificadas por revisão automatizada dos testes de contrato.
- **SC-005**: A suíte completa da biblioteca (incluindo a integração) passa com o padrão mínimo de cobertura vigente (95%), e consumidores sem Apollo observam zero mudanças: API pública idêntica à versão anterior.

## Premissas

- O alvo é o Apollo Server na família de versões atual documentada no link da entrada (modelo de plugins por eventos: `serverWillStart`, shutdown, etc.); consumo do modelo como referência normativa, não como acoplamento a detalhes internos não públicos.
- A integração reutiliza integralmente o mapeamento schema→MCP existente — nenhuma regra nova de conversão é inventada para esta feature (princípio I: schemas são a fonte de verdade; YAGNI).
- A dependência do Apollo Server é tratada como opcional/parcial no grafo de dependências do pacote, de modo que instalação da biblioteca isolada continue sem ela (alinha-se à FR-005 e ao Princípio IV).
- Supõe-se compatibilidade com a faixa de versões do `graphql` já declarada pelo projeto (feature 003); divergências são tratadas como caso de borda documentado, não como redesign.
- Hot reload de schema após startup está fora do escopo mínimo (caso de borda explicitado); será revisitado apenas se o consumidor real exigir.
- A implementação seguirá TDD rigorosamente e atualizará `README`/`AGENTS` conforme a política de sincronização vigente do repositório.
