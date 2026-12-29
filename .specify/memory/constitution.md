<!-- Sync Impact Report — rascunho temporário para revisão humana.
     Este material NÃO é conteúdo governamental; remover antes do commit.

     - Versão: 1.2.0 -> 1.3.0 (MINOR)
       Racional: acréscimo de princípio novo ("Conformidade de código
       JavaScript/TypeScript — Standard Style", a pedido do usuário), que
       adiciona regra normativa sem remover ou redefinir princípios existentes.
     - Princípios modificados: nenhum renomeado; I–IV permanecem inalterados.
       Novo Princípio V acrescentado.
     - Seções adicionadas: nenhuma seção nova; o Development Workflow passou a
       exigir, no gate de revisão pré-merge, verificação de aderência ao
       Standard Style além das regras já existentes (idioma, TDD,
       rastreabilidade schema→MCP).
     - Seções removidas: nenhuma.
     - Observação de arbitragem: a nova regra define que, em conflito com a
       constitution, esta prevalece e o desvio deve ser justificado na
       constitution/plano e documentado na seção de notas da task
       correspondente — coerente com a cláusula de supremacia da Governance.
     - TODOs pendentes: nenhum (sem placeholders deliberadamente adiados).
-->

# graphql-schema-to-mcp Constitution

## Core Principles

### I. GraphQL Schema como Fonte de Verdade (OBRIGATÓRIO)

Toda ferramenta, recurso ou tipo exposto pelo servidor MCP DEVE ser derivado e rastreável a elementos do schema GraphQL (tipos, queries ou mutations). O mapeamento entre o modelo GraphQL e os artefatos MCP deve ser determinístico e documentado; nenhum comportamento pode depender de convenções implícitas fora do schema.

Racional: o bridge precisa de previsibilidade e auditabilidade — qualquer saída MCP deve poder ser explicada a partir do SDL/resolvers, o que facilita debugging e validação por testes de contrato.

### II. Conformidade com o Protocolo MCP

Cada ferramenta MCP DEVE expor entrada tipada validada por um JSON Schema derivado dos tipos GraphQL correspondentes. As respostas DEVEM seguir o formato esperado pelo protocolo; erros devem ser propagados de forma estruturada e legível, sem vazar detalhes internos (stack traces, credenciais ou dados sensíveis) ao cliente.

Racional: clientes LLM dependem de um contrato estável e de validação clara de entradas para chamarem as ferramentas com sucesso; conformidade estrita evita falhas silenciosas e acoplamento frágil.

### III. Desenvolvimento Orientado a Testes — TDD (NON-NEGOTIABLE)

Toda implementação DEVE seguir o desenvolvimento orientado a testes (TDD): o teste é escrito antes do código de produção correspondente, escreve-se apenas o código mínimo para fazer cada teste passar e, em seguida, teste e código são refatorados mantendo os testes verdes. O ciclo vermelho-verde-refatorar — escrever um teste com falha para o comportamento pretendido, implementar o mínimo para aprová-lo e então simplificar — aplica-se a toda funcionalidade nova, correção e alteração de lógica existente, sem exceções não documentadas.

Como subconjunto obrigatório deste princípio, toda ferramenta derivada do schema deve ser acompanhada de testes de contrato que validem o mapeamento, a validação de entrada e o formato da resposta. Qualquer mudança no SDL que afete uma ferramenta exposta exige atualização (ou remoção) correspondente da ferramenta antes do lançamento.

Referência normativa: https://www.ibm.com/br-pt/think/topics/test-driven-development — os termos deste princípio (teste escrito antes da implementação, ciclo vermelho-verde-refatorar, refatoração após o verde) alinham-se à terminologia dessa referência.

Racional: como as ferramentas são geradas por convenções sobre o schema, regressões de mapeamento e de lógica do bridge são silenciosas; escrever os testes antes da implementação garante cobertura mínima de todo código, funciona como especificação executável e evita que pequenos problemas se tornem maiores em runtime nos clientes MCP.

### IV. Simplicidade e Dependências Mínimas (YAGNI)

O projeto deve começar simples e evoluir sob demanda: nenhuma capacidade além do propósito central do bridge GraphQL→MCP pode ser implementada sem justificativa documentada. Toda dependência externa adicionada DEVE ter papel claro no fluxo principal, ser mínima em escopo e ser removida quando deixar de justificar-se.

Racional: o projeto está em estágio inicial; complexidade prematura aumenta custo de manutenção e superfície de falhas sem benefício proporcional.

### V. Conformidade de Código JavaScript/TypeScript — Standard Style (OBRIGATÓRIO)

Toda implementação em JavaScript ou TypeScript deste projeto DEVE seguir o **Standard Style** (https://standardjs.com/rules), conforme as regras definidas na skill `.agents/skills/standard-style/` do repositório. A aderência vale para arquivos `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts` e `.tsx` em qualquer fase do projeto (`spec → plan → tasks → implementação`), incluindo código gerado por IA e código escrito manualmente, **sem exceções implícitas**.

Regras de enforcement:

- A conformidade é verificada pelas regras definidas na skill (linter `standard` para JS/JSX/MJS/CJS; `ts-standard` ou ESLint + `eslint-config-standard` para TS/TSX), conforme os comandos documentados na própria skill.
- Nenhum arquivo pode ser aceito em code review se as regras da skill reportarem erros.
- Preferir correção automática (`standard --fix` / `ts-standard --fix`) a desabilitar qualquer regra; overrides de linter (ex.: `eslint-disable`) exigem comentário explicando o motivo, com referência à constituição ou à task.

Arbitragem de conflito: se uma regra do Standard Style entrar em conflito com uma decisão deste projeto registrada na constitution, **a constitution prevalece** e o desvio DEVE ser explicitamente justificado na constitution ou nos planos, e documentado na seção de notas da task correspondente.

Racional: estilo uniforme reduz ruído em review e diffs, elimina discussões manuais sobre formatação e mantém qualquer ferramenta ou agente (humano ou IA) alinhado a um contrato de estilo verificável por máquina.

## Additional Constraints

- Runtime alvo: Node.js com módulo CommonJS, conforme `package.json` existente (`"type": "commonjs"`). A versão mínima do runtime deve ser alinhada à versão do SDK de MCP adotado.
- Segredos e credenciais (tokens GraphQL, API keys) nunca devem ser commitados nem impressos em logs; DEVEM vir de variáveis de ambiente ou configuração local fora do controle de versão.
- Nomes de ferramentas e recursos expostos via MCP são estáveis uma vez publicados; alterações de nome são tratadas como mudanças incompatíveis (MAJOR).

## Development Workflow

- Toda implementação DEVE seguir o ciclo vermelho-verde-refatorar do Princípio III (TDD), começando por testes que falham para o comportamento pretendido e só então escrevendo o código mínimo correspondente.
- Toda funcionalidade nova DEVE começar com o mapeamento schema→MCP documentado, acompanhado de testes de contrato conforme o Princípio III.
- Mudanças no SDL que afetem ferramentas expostas devem ser tratadas junto com a atualização das ferramentas correspondentes, no mesmo incremento; melhorias em código legado existentes também passam pelo ciclo TDD antes do merge.
- **Documentação sincronizada com o repositório**: toda alteração que mude comportamento, toolchain, dependências ou estrutura do projeto DEVE ser refletida em `AGENTS.md` e/ou `README.md`, sempre que fizer sentido para o conteúdo desses documentos; refactors internos sem impacto no comportamento documentado podem dispensar atualização. Documento defasado (descreve estado que não existe mais) deve ser corrigido assim que for identificado, com a mesma disciplina de revisão dos demais artefatos.
- Gates antes do merge: (1) a suíte de testes passa, evidenciando o ciclo TDD na revisão (testes escritos antes do código); (2) a revisão confirma aderência à constituição — em especial regras de idioma, TDD, rastreabilidade schema→MCP e, para código JS/TS, conformidade com o Standard Style (Princípio V: linter da skill sem erros); (3) alterações relevantes foram refletidas em `AGENTS.md`/`README.md` conforme a regra acima.

## Governance

Esta constituição substitui qualquer outra prática ou convenção de desenvolvimento em caso de conflito. Emendas são propostas via alteração deste arquivo com justificativa explícita da mudança.

- Política de versionamento: MAJOR para remoções ou redefinições incompatíveis de princípios ou regras; MINOR para adição ou expansão material de princípios/seções; PATCH para esclarecimentos, correções de redação e refinamentos sem impacto semântico.
- A data de última emenda DEVE ser atualizada a cada alteração aprovada; a versão corrente é registrada na linha `Version` abaixo.
- Revisão de conformidade: todo `plan.md`/`tasks.md` e toda revisão de PR devem verificar aderência aos princípios acima, incluindo evidência de TDD (testes escritos antes da implementação), atualização da documentação do repositório quando aplicável e, para código JS/TS, verificação de que o linter definido na skill `standard-style` não reporta erros; violações bloqueiam o merge até correção ou justificativa registrada.

**Version**: 1.3.0 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-28


## Regras de Idioma (OBRIGATÓRIO)

- Todos os artefatos narrativos (constitution, spec.md, plan.md, research.md, data-model.md, quickstart.md, contracts/ e tasks.md) devem ser redigidos **em português brasileiro (pt-BR)**.
- IDs, códigos e rótulos técnicos mantêm seus formatos padrão: `FR-001`, `SC-001`, `T001`, `[P]`, `[US1]`, `MUST`, `NEEDS CLARIFICATION`.
- Nomes de código (variáveis, classes, funções, endpoints) permanecem **em inglês** por convenção da indústria.
- Todos os comentários no código-fonte devem ser escritos **em português brasileiro (pt-BR)**.