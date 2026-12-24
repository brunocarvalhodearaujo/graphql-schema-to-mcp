# Especificação do Recurso: Compatibilidade com GraphQL-JS >= 16

**Branch da Funcionalidade**: `003-graphql-16-compat` (criada automaticamente pelo hook `before_specify`, se configurado; caso contrário, branch atual do repositório)

**Criada em**: 2026-12-24

**Status**: Rascunho

**Entrada**: Descrição do usuário: "compatibilidade com o graphql >= 16"

## Cenários de Usuário & Testes *(obrigatório)*

### História de Usuário 1 - Consumidor com GraphQL-JS 16.x usa a biblioteca sem conflito de versões (Prioridade: P1)

Como mantenedor de uma aplicação que já usa GraphQL-JS na série 16.x, quero instalar `graphql-schema-to-mcp` e usar o bridge para expor meu schema como servidor MCP, pois hoje a dependência do pacote está presa à série 17.x e me impede de adotar a biblioteca sem um upgrade forçado (ou sem divergir minha própria árvore de módulos). Após esta funcionalidade, a instalação deve resolver sem conflito com o GraphQL-JS 16.x já presente no meu projeto, e as ferramentas/recursos MCP gerados devem se comportar exatamente como na série atual.

**Por que esta prioridade**: Este é o valor central da feature — sem ela, todo consumidor que esteja em GraphQL-JS 16.x fica bloqueado de usar a biblioteca, e a afirmação de compatibilidade ">= 16" seria apenas documentação sem efeito prático. É também o cenário que justifica o restante do trabalho.

**Teste independente**: Pode ser testada isoladamente criando um projeto de exemplo com GraphQL-JS 16.x instalado, instalando `graphql-schema-to-mcp` e exercendo a API pública (`schemaToMcp`) contra um schema fictício simples — sem precisar de nenhum outro consumidor ou versão além da própria biblioteca.

**Cenários de Aceitação**:

1. **Dado** um projeto com GraphQL-JS 16.x instalado, **Quando** `graphql-schema-to-mcp` for instalado e a resolução de dependências for concluída, **Então** nenhuma violação de versão/conflito deve ser reportada pelo gerenciador de pacotes, e a biblioteca deve carregar sem erro.
2. **Dado** o mesmo schema GraphQL válido usado como referência na suíte atual, **Quando** as ferramentas e recursos MCP forem gerados com GraphQL-JS 16.x, **Então** nomes, descrições, tipos de entrada obrigatórios/opcionais e formatos de resposta devem ser idênticos aos gerados atualmente com a série em uso no repositório.
3. **Dado** uma entrada inválida enviada a uma ferramenta MCP, **Quando** a validação falhar, **Então** o erro estruturado deve manter o mesmo formato (sem stack traces nem detalhes internos) independentemente da série do GraphQL-JS em uso.

---

### História de Usuário 2 - Mantenedor: intervalo de versões suportado declarado, testado e documentado (Prioridade: P2)

Como mantenedor da biblioteca, quero que a faixa de versões do GraphQL-JS suportada seja declarada explicitamente nos metadados do pacote, validada pela suíte automatizada em cada série suportada e refletida na documentação pública, pois uma afirmação de compatibilidade sem verificação torna-se obsoleta silenciosamente quando as séries evoluem. Quero também garantir que a mudança não regreda nada: os consumidores hoje em GraphQL-JS 17.x devem continuar funcionando exatamente como antes (nomes de ferramentas/recursos estáveis, mesma validação).

**Por que esta prioridade**: Sem o intervalo declarado e coberto por testes, a compatibilidade declarada na História 1 degrada com o tempo; e sem a garantia de não-regressão, corrigir um problema de adoção pode criar outro para a base atual de usuários. É o trabalho de sustentabilidade da feature.

**Teste independente**: Pode ser testada isoladamente executando a suíte completa de testes em cada série do GraphQL-JS dentro do intervalo suportado (incluindo a série atual do repositório) e inspecionando os metadados públicos do pacote e a documentação correspondente — sem depender de nenhum consumidor externo.

**Cenários de Aceitação**:

1. **Dado** o intervalo de versões suportadas definido pela feature, **Quando** as séries desse intervalo forem executadas em um ambiente isolado (ex.: dependência substituída para cada série), **Então** 100% dos testes da suíte devem passar em cada série, mantendo o padrão mínimo de cobertura vigente do projeto.
2. **Dado** os metadados públicos do pacote após a feature, **Quando** inspecionados, **Então** devem comunicar explicitamente a faixa de versões do GraphQL-JS aceita (inclusive a versão mínima e as séries cobertas), sem ambiguidade para o consumidor.
3. **Dado** um projeto que hoje funciona com a série atual do GraphQL-JS, **Quando** a nova versão da biblioteca for adotada sem alterar sua configuração, **Então** tools/resources devem continuar expostas com os mesmos nomes e contratos (nenhuma mudança incompatível não anunciada).

---

### História de Usuário 3 - Consumidor em versão anterior à mínima: suporte claro e diagnóstico compreensível (Prioridade: P3)

Como consumidor que tentou usar uma série anterior à mínima suportada (ex.: GraphQL-JS 15.x ou menor), quero um sinal explícito — na documentação do pacote ou na falha de instalação/carregamento — de que a versão não é suportada e qual é a faixa válida, pois hoje qualquer incompatibilidade se manifesta como erro profundo e difícil de interpretar dentro da biblioteca.

**Por que esta prioridade**: É uma garantia de borda: protege a experiência de quem está fora do intervalo sem afetar o fluxo principal, e reduz suporte/ruído para mantenedores. Tem valor real, mas não bloqueia a entrega do valor central.

**Teste independente**: Pode ser testada isoladamente instalando/executando a biblioteca contra uma versão anterior à mínima dentro de um projeto descartável e verificando que a saída comunica o problema e a faixa suportada — sem tocar em nenhum outro cenário da feature.

**Cenários de Aceitação**:

1. **Dado** um projeto com GraphQL-JS anterior à série mínima suportada, **Quando** `graphql-schema-to-mcp` for instalado ou carregado, **Então** o resultado deve indicar de forma clara que a versão não é suportada e qual intervalo de versões é aceito (por mensagem de erro compreensível e/ou documentação pública), em vez de falhar com um erro opaco interno.
2. **Dado** qualquer caminho de uso da biblioteca dentro da faixa suportada, **Quando** comparado com caminhos fora dela, **Então** nenhuma afirmação de compatibilidade deve sugerir suporte a versões anteriores à mínima.

---

### Casos de Borda

- O que acontece quando uma série do GraphQL-JS dentro do intervalo declarado ainda não foi validada pela suíte no momento do lançamento? A documentação deve declarar exatamente o que foi validado (por exemplo, listar as séries verificadas), em vez de presumir compatibilidade.
- Como o sistema lida com divergências sutis entre séries da mesma API GraphQL-JS (comportamento de AST/reflexão) — a equivalência de tools/resources é garantida por testes de contrato rodados em cada série suportada, não apenas por premissa.
- O que acontece quando um consumidor combina versões diferentes do GraphQL-JS na própria árvore (duplicação transitiva)? A biblioteca deve manter comportamento previsível com a instância que realmente resolve para ela; o intervalo declarado guia o consumidor sobre o que é aceitável.
- Como se comporta uma dependência futura (nova série major) fora do intervalo no momento da feature? O intervalo declarado simplesmente não a inclui até ser validada e adicionado em incremento posterior — sem promessa implícita de atualização automática.

## Requisitos *(obrigatório)*

### Requisitos Funcionais

- **FR-001**: A biblioteca DEVE (MUST) aceitar GraphQL-JS a partir da série 16.x (inclusive) como dependência/runtime válido, permitindo que consumidores com essa série instalem e usem `graphql-schema-to-mcp` sem conflito de resolução de versões.
- **FR-002**: A faixa de versões do GraphQL-JS suportada DEVE (MUST) ser declarada explicitamente nos metadados públicos do pacote (campo de compatibilidade de dependência) e refletida na documentação pública da biblioteca, identificando a versão mínima aceita.
- **FR-003**: Para cada série do GraphQL-JS dentro da faixa suportada, as ferramentas e recursos MCP gerados DEVERÃO ser funcionalmente idênticos aos da série atual: mesmos nomes, descrições, contratos de entrada (obrigatórios/opcionais) e formatos de resposta/sucesso.
- **FR-004**: A suíte automatizada DEVE (MUST) ser executada em pelo menos uma versão representativa de cada série dentro da faixa suportada (incluindo a série atual do repositório), mantendo 100% de aprovação e o padrão mínimo de cobertura vigente, como evidência de compatibilidade por série.
- **FR-005**: Nenhuma mudança incompatível não anunciada DEVE (MUST NOT) ser introduzida para consumidores que hoje estão na série atual do GraphQL-JS: nomes de tools/resources e contratos públicos permanecem estáveis (regra já vigente no projeto).
- **FR-006**: Consumidores que estiverem com uma versão anterior à mínima suportada DEVEM receber sinalização clara (documentação pública e/ou falha compreensível ao instalar/carregar) indicando a faixa de versões aceita, em vez de erro interno opaco.
- **FR-007**: A documentação do repositório (`README`/`AGENTS`, quando fizer sentido conforme a política de sincronização vigente) DEVE (MUST) ser atualizada para refletir o novo intervalo de compatibilidade sempre que ele mudar ou for estabelecido por esta feature.

### Entidades-Chave *(incluir se o recurso envolve dados)*

- **Faixa de versões suportada**: Representa o intervalo contínuo de séries do GraphQL-JS aceito pela biblioteca (mínimo, máximos declarados e séries efetivamente validadas). É a entidade central da feature: governa instalação, testes e comunicação ao consumidor.
- **Série validada**: Registro individual das versões/séries do GraphQL-JS contra as quais os testes de contrato schema→MCP foram executados com sucesso dentro da faixa suportada; alimenta a honestidade da afirmação de compatibilidade na documentação.

## Critérios de Êxito *(obrigatório)*

### Resultados Mensuráveis

- **SC-001**: 100% dos testes automatizados da biblioteca passam em cada série do GraphQL-JS dentro da faixa suportada (execução isolada por série), mantendo o padrão de cobertura mínimo vigente (95%).
- **SC-002**: Para um schema de referência idêntico, a lista de tools/resources e seus contratos (nomes, descrições, entradas obrigatórias/opcionais) é 100% igual entre a série mínima suportada e a série atual do repositório.
- **SC-003**: Um consumidor que instala a biblioteca em um projeto GraphQL-JS 16.x conclui a instalação sem qualquer conflito de resolução de versões, em 100% dos testes de instalação executados.
- **SC-004**: A documentação pública da biblioteca comunica o intervalo suportado (inclusive a versão mínima) de forma inequívoca — verificável por revisão do conteúdo publicado, sem ambiguidade sobre séries anteriores à mínima.
- **SC-005**: Consumidores atuais na série atual não experimentam nenhuma mudança de comportamento não anunciada após adotar a nova versão da biblioteca (suite existente e contratos públicos inalterados).

## Premissas

- "GraphQL >= 16" refere-se ao pacote de runtime `graphql` (GraphQL-JS) — é a única dependência GraphQL direta do projeto hoje; nenhuma outra implementação de GraphQL (ex.: bibliotecas de servidor de terceiros) faz parte desta feature.
- A série mínima suportada passa a ser 16.x (interpretação literal da entrada ">= 16"); não há intenção de suportar séries anteriores à 16 nesta feature.
- A mudança é tratada como compatibilidade ampliação de dependência, não como redesign: o comportamento público observado (tools/resources/validação) deve permanecer idêntico entre séries suportadas; qualquer incompatibilidade real encontrada na verificação será escalada ao processo normal de versionamento do projeto antes de ser aceita.
- A execução da suíte em múltiplas séries do GraphQL-JS dentro do mesmo repositório (mecanismo concreto: substituição controlada de dependência, ambientes separados ou matriz de CI) é responsabilidade do planejamento (`/speckit.plan`), não desta especificação — o requisito aqui é o resultado verificável (FR-004/SC-001), não o instrumento.
- A versão atual do repositório em uso é a série 17.x do GraphQL-JS; ela permanece dentro da faixa suportada e serve como linha de base de comparação (não-regressão).
- Supõe-se que não há necessidade de alterar nomes públicos nem semânticas de schema→MCP para atingir a compatibilidade — se a investigação posterior revelar o contrário, isso será registrado como decisão explícita no planejamento, conforme as regras de estabilidade já vigentes.
