<!-- Sync Impact Report — rascunho temporário para revisão humana.
     Este material NÃO é conteúdo governamental; remover antes do commit.

     - Versão: inexistente -> 1.0.0 (adoção inicial)
       O arquivo anterior continha apenas o template core não resolvido, com todos os
       placeholders originais, sem princípios ou datas preenchidos; não havia versão
       ratificada a incrementar. Esta atualização formaliza a adoção inicial em 1.0.0.
     - Princípios do template preenchidos:
       Principle 1 -> I. GraphQL Schema como Fonte de Verdade (OBRIGATÓRIO)
       Principle 2 -> II. Conformidade com o Protocolo MCP
       Principle 3 -> III. Testes de Contrato Antes da Implementação (NON-NEGOTIABLE)
       Principle 4 -> IV. Simplicidade e Dependências Mínimas (YAGNI)
     - Seções nomeadas: Additional Constraints, Development Workflow; GOVERNANCE_RULES preenchida.
     - Regras de Idioma herdadas do preset `speckit-ptbr`, com a regra sobre comentários
       alterada por demanda do usuário: de "idioma acordado na constituição (padrão: inglês)"
       para "obrigatoriamente em português brasileiro (pt-BR)".
     - Seções removidas: nenhuma.
     - TODOs pendentes: nenhum (sem placeholders deliberadamente adiados).
-->

# graphql-to-mcp Constitution

## Core Principles

### I. GraphQL Schema como Fonte de Verdade (OBRIGATÓRIO)

Toda ferramenta, recurso ou tipo exposto pelo servidor MCP DEVE ser derivado e rastreável a elementos do schema GraphQL (tipos, queries ou mutations). O mapeamento entre o modelo GraphQL e os artefatos MCP deve ser determinístico e documentado; nenhum comportamento pode depender de convenções implícitas fora do schema.

Racional: o bridge precisa de previsibilidade e auditabilidade — qualquer saída MCP deve poder ser explicada a partir do SDL/resolvers, o que facilita debugging e validação por testes de contrato.

### II. Conformidade com o Protocolo MCP

Cada ferramenta MCP DEVE expor entrada tipada validada por um JSON Schema derivado dos tipos GraphQL correspondentes. As respostas DEVEM seguir o formato esperado pelo protocolo; erros devem ser propagados de forma estruturada e legível, sem vazar detalhes internos (stack traces, credenciais ou dados sensíveis) ao cliente.

Racional: clientes LLM dependem de um contrato estável e de validação clara de entradas para chamarem as ferramentas com sucesso; conformidade estrita evita falhas silenciosas e acoplamento frágil.

### III. Testes de Contrato Antes da Implementação (NON-NEGOTIABLE)

Toda ferramenta derivada do schema deve ser acompanhada de testes de contrato que validem o mapeamento, a validação de entrada e o formato da resposta; esses testes são escritos antes ou junto com a implementação do mapeamento. Qualquer mudança no SDL que afete uma ferramenta exposta exige atualização (ou remoção) correspondente da ferramenta antes do lançamento.

Racional: como as ferramentas são geradas por convenções sobre o schema, regressões de mapeamento são silenciosas; sem testes de contrato, os erros só aparecem em runtime nos clientes MCP.

### IV. Simplicidade e Dependências Mínimas (YAGNI)

O projeto deve começar simples e evoluir sob demanda: nenhuma capacidade além do propósito central do bridge GraphQL→MCP pode ser implementada sem justificativa documentada. Toda dependência externa adicionada DEVE ter papel claro no fluxo principal, ser mínima em escopo e ser removida quando deixar de justificar-se.

Racional: o projeto está em estágio inicial; complexidade prematura aumenta custo de manutenção e superfície de falhas sem benefício proporcional.

## Additional Constraints

- Runtime alvo: Node.js com módulo CommonJS, conforme `package.json` existente (`"type": "commonjs"`). A versão mínima do runtime deve ser alinhada à versão do SDK de MCP adotado.
- Segredos e credenciais (tokens GraphQL, API keys) nunca devem ser commitados nem impressos em logs; DEVEM vir de variáveis de ambiente ou configuração local fora do controle de versão.
- Nomes de ferramentas e recursos expostos via MCP são estáveis uma vez publicados; alterações de nome são tratadas como mudanças incompatíveis (MAJOR).

## Development Workflow

- Toda funcionalidade nova DEVE começar com o mapeamento schema→MCP documentado, acompanhado de testes de contrato conforme o Princípio III.
- Mudanças no SDL que afetem ferramentas expostas devem ser tratadas junto com a atualização das ferramentas correspondentes, no mesmo incremento.
- Gates antes do merge: (1) a suíte de testes passa; (2) a revisão confirma aderência à constituição — em especial regras de idioma e rastreabilidade schema→MCP.

## Governance

Esta constituição substitui qualquer outra prática ou convenção de desenvolvimento em caso de conflito. Emendas são propostas via alteração deste arquivo com justificativa explícita da mudança.

- Política de versionamento: MAJOR para remoções ou redefinições incompatíveis de princípios ou regras; MINOR para adição ou expansão material de princípios/seções; PATCH para esclarecimentos, correções de redação e refinamentos sem impacto semântico.
- A data de última emenda DEVE ser atualizada a cada alteração aprovada; a versão corrente é registrada na linha `Version` abaixo.
- Revisão de conformidade: todo `plan.md`/`tasks.md` e toda revisão de PR devem verificar aderência aos princípios acima; violações bloqueiam o merge até correção ou justificativa registrada.

**Version**: 1.0.0 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-24


## Regras de Idioma (OBRIGATÓRIO)

- Todos os artefatos narrativos (constitution, spec.md, plan.md, research.md, data-model.md, quickstart.md, contracts/ e tasks.md) devem ser redigidos **em português brasileiro (pt-BR)**.
- IDs, códigos e rótulos técnicos mantêm seus formatos padrão: `FR-001`, `SC-001`, `T001`, `[P]`, `[US1]`, `MUST`, `NEEDS CLARIFICATION`.
- Nomes de código (variáveis, classes, funções, endpoints) permanecem **em inglês** por convenção da indústria.
- Todos os comentários no código-fonte devem ser escritos **em português brasileiro (pt-BR)**.
