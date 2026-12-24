# Especificação do Recurso: Migração da dependência MCP (`@modelcontextprotocol/sdk` → novos pacotes MCP 2.x)

**Branch da Funcionalidade**: `002-mcp-sdk-v2-migration`

**Criada em**: 2026-12-24

**Status**: Rascunho (Q1 de escopo resolvida em 2026-12-24 — cutover completo; pendente apenas `/speckit.tasks` para iniciar implementação)

**Entrada**: Descrição do usuário: "migração do pacote @modelcontextprotocol/sdk para o @modelcontextprotocol/server"

## Cenários de Usuário & Testes *(obrigatório)*

### História de Usuário 1 - Consumidor da biblioteca não percebe a troca de pacotes MCP (Prioridade: P1)

Como consumidor da biblioteca `graphql-schema-to-mcp`, quero atualizar minhas dependências sem alterar o código que chama a biblioteca, pois uma troca interna de pacotes do protocolo MCP não deve mudar a API pública nem o comportamento das ferramentas expostas. Ao instalar a nova versão e iniciar um servidor MCP apontando para meu schema GraphQL, as mesmas tools/resources devem ser descobertas com os mesmos nomes, descrições e validações de entrada de antes.

**Por que esta prioridade**: A biblioteca existe para converter schemas GraphQL em servidores MCP; se a migração quebrar essa garantia, todo o valor entregue deixa de existir para o consumidor, independentemente da qualidade interna da troca de pacotes.

**Teste independente**: Pode ser testada isoladamente levantando um servidor MCP com um schema fictício simples (uma `Query` e uma `Mutation`) usando a API pública da biblioteca pós-migração e comparando a listagem de tools/resources com a gerada antes da migração — sem precisar de nenhum outro componente da biblioteca.

**Cenários de Aceitação**:

1. **Dado** um schema GraphQL válido já funcional na versão atual, **Quando** o servidor for iniciado após a migração, **Então** a listagem de tools/resources descoberta pelo cliente MCP deve ser idêntica (nomes, descrições e entradas obrigatórias/opcionais) à gerada antes da migração.
2. **Dado** um argumento com validação obrigatória em uma operation, **Quando** o cliente MCP enviar entrada inválida, **Então** a resposta de erro deve manter o mesmo formato estruturado (sem stack traces ou detalhes internos), igual ao comportamento anterior.
3. **Dado** a API pública da biblioteca (`schemaToMcp` e tipos associados), **Quando** inspecionada após a migração, **Então** ela deve continuar com a mesma assinatura, sem renomeações ou remoções de parâmetros (nome público estável é um requisito do projeto).

---

### História de Usuário 2 - Manutenção: repositório limpo de dependências legadas e suíte de testes verde (Prioridade: P2)

Como mantenedor do repositório, quero que a migração remova por completo o pacote legado `@modelcontextprotocol/sdk` das dependências e da árvore de módulos instalados, pois manter dois pacotes distintos de implementação MCP no mesmo grafo aumenta risco de bugs de protocolo sutil (versões divergentes de tipos/transportes) e dificulta auditoria de segurança. Após a migração, toda a suíte de testes automatizada existente deve passar integralmente com o padrão de cobertura atual do projeto.

**Por que esta prioridade**: Garante que a troca seja real e verificável em vez de superficial (importações parcialmente migradas), e protege contra regressões silenciosas — o projeto exige evidência de testes antes da implementação.

**Teste independente**: Pode ser testada isoladamente instalando as dependências do repositório pós-migração, executando a suíte completa e verificando que não resta nenhuma referência ao pacote legado em nenhum arquivo-fonte, exemplo ou documentação.

**Cenários de Aceitação**:

1. **Dado** o repositório após a migração, **Quando** as dependências forem instaladas do zero, **Então** o pacote `@modelcontextprotocol/sdk` não deve estar presente na árvore de módulos (direta ou transitiva), e o pacote MCP adotado no seu lugar deve estar.
2. **Dado** todos os testes existentes do repositório (unitários, contratos schema→MCP e propagação de erros), **Quando** a suíte completa for executada, **Então** 100% dos testes devem passar mantendo o padrão mínimo de cobertura vigente (95%) sem redução de asserts comportamentais.
3. **Dado** os arquivos-fonte, exemplos e documentos do repositório, **Quando** busca pelo nome do pacote legado for realizada em todo o repositório, **Então** nenhuma ocorrência deve permanecer (documentação pública atualizada para refletir o novo uso).

---

### História de Usuário 3 - Exemplos executáveis continuam funcionando ponta a ponta (Prioridade: P3)

Como usuário da biblioteca avaliando exemplos, quero que os exemplos documentados do repositório (servidor via stdio e servidor via HTTP) continuem compilando e rodando após a migração, pois eles são a porta de entrada para avaliar a biblioteca; um exemplo quebrado comunica incapacidade mesmo com o núcleo funcionando.

**Por que esta prioridade**: Os exemplos demonstram o valor da biblioteca, mas não fazem parte do artefato publicado; sua quebra impacta adoção e confiança, sem afetar consumidores existentes.

**Teste independente**: Pode ser testada isoladamente executando cada um dos dois fluxos documentados (cliente ↔ servidor) até o fim, sem depender de testes unitários.

**Cenários de Aceitação**:

1. **Dado** o fluxo de exemplo via stdio, **Quando** cliente e servidor forem inicializados conforme os passos do exemplo, **Então** o cliente deve listar as tools e concluir pelo menos uma chamada de tool com sucesso.
2. **Dado** o fluxo de exemplo via HTTP (streamable), **Quando** o servidor Express for iniciado e o cliente conectado, **Então** o cliente deve descobrir e invocar tools/resources com o mesmo resultado funcional do fluxo anterior à migração.

---

### Casos de Borda

- O que acontece se um consumidor estiver fixado em uma versão intermediária da dependência MCP? A biblioteca deve declarar um intervalo de versões compatível e documentar qual é adotado após a migração.
- Como o projeto reage se os novos pacotes MCP exigirem runtime/entrypoints incompatíveis com o formato CommonJS vigente do repositório? O caso é tratado como risco técnico na fase de planejamento; a especificação não permite troca silenciosa do módulo (restrição existente do projeto).
- Ambiguidade entre dois ou mais transportes equivalentes nos novos pacotes MCP para o cenário HTTP: apenas o comportamento observável final (exemplo HTTP funcionando ponta a ponta) é critério, a escolha técnica pertence ao planejamento.

## Requisitos *(obrigatório)*

### Requisitos Funcionais

- **FR-001**: O repositório DEVE (MUST) adotar, como única implementação do protocolo MCP, os pacotes atuais da família `@modelcontextprotocol` (2.x), removendo integralmente o pacote legado `@modelcontextprotocol/sdk` das dependências diretas e dos exemplos/testes.
- **FR-002**: A API pública da biblioteca DEVE (MUST) permanecer inalterada após a migração — mesma assinatura, mesmos nomes e mesma semântica de registro de tools/resources derivadas do schema GraphQL (rastreabilidade schema→MCP preservada).
- **FR-003**: Os nomes e identidades públicos das tools e resources expostas via MCP DEVE(S) permanecer inalterados; qualquer alteração seria mudança incompatível, o que está fora do escopo desta migração.
- **FR-004**: As respostas estruturadas de erro (validação de entrada, falhas internas) DEVEM manter o mesmo formato e conteúdo observável pelo cliente, sem vazamento de detalhes internos (stack traces, credenciais).
- **FR-005**: Toda a suíte de testes existente DEVE (MUST) passar integralmente após a migração, mantendo o padrão mínimo de cobertura de 95% vigente no projeto.
- **FR-006**: Os exemplos documentados (stdio e HTTP/Express) DEVEM continuar compilando e executar ponta a ponta com o mesmo fluxo funcional (listar tools/resources e concluir chamada(s)).
- **FR-007**: A documentação pública do repositório (README em ambos os idiomas, guias de exemplo) DEVE ser atualizada para refletir as importações e o uso pós-migração, sem referências remanescentes ao pacote legado.
- **FR-008**: A versão da dependência MCP adotada DEVE estar fixada no manifesto do projeto com intervalo que permita atualizações de correção sem Breaking Changes (política padrão caret para a linha 2.x).

*Nota: este recurso é uma migração de dependências/infraestrutura; não envolve dados de usuário persistidos e por isso a seção Entidades-Chave não se aplica.*

## Critérios de Êxito *(obrigatório)*

### Resultados Mensuráveis

- **SC-001**: 100% dos testes existentes do repositório passam após a migração, sem redução das taxas mínimas de cobertura vigentes (95%).
- **SC-002**: Zero ocorrências do pacote legado `@modelcontextprotocol/sdk` em fontes, exemplos, documentos e na árvore de módulos instalada (verificação verificável por busca textual + inspeção da árvore).
- **SC-003**: A listagem de tools/resources observada por um cliente MCP antes e depois da migração é 100% idêntica em nomes, descrições e validações de entrada para o mesmo schema GraphQL.
- **SC-004**: Os 2 fluxos de exemplo documentados (stdio e HTTP) executam ponta a ponta com taxa de sucesso de 100% (cliente descobre e ao menos uma invocação conclui sem erro).
- **SC-005**: Consumidores que atualizam apenas as dependências não precisam alterar nenhuma linha do código que usa a biblioteca API publicamente (zero mudanças requeridas na integração, validado por comparação da API antes/depois).

## Premissas

- O repositório já está com Node.js CommonJS (`"type": "commonjs"`); assume-se que os pacotes MCP 2.x adotados oferecem compatibilidade com esse formato — se não, isso é descoberta bloqueante registrada na fase de planejamento, não decisão silenciosa.
- Assume-se `zod` major v4 já presente no projeto (compatível com os requisitos dos novos pacotes MCP); nenhuma outra dependência funcional é adicionada além do conjunto oficial da família MCP.
- A migração preserva comportamento: nenhum recurso novo de protocolo é adicionado nesta etapa (escopo deliberadamente mínimo — YAGNI, conforme constituição).
- Sem impacto em segredos/credenciais; nenhuma mudança de configuração externa é esperada para consumidores.
- **Q1 (resolvida)**: escopo confirmado como *cutover completo* — `src/` migra para o pacote `@modelcontextprotocol/server`, código client-side de testes/exemplos migra para `@modelcontextprotocol/client`, e o pacote legado `@modelcontextprotocol/sdk` é removido por completo do repositório (dependências diretas, fontes, exemplos, documentação). Nenhum outro pacote da família 2.x (ex.: `core`) será declarado dependência direta além dos exigidos pelos pacotes adotados.