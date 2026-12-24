# Pesquisa (Fase 0): Bridge GraphQL → MCP

**Recurso**: `001-schema-to-mcp` | **Data**: 2026-12-24 | **Plano**: [plan.md](./plan.md)

Todas as incógnitas do Contexto Técnico foram resolvidas nesta fase. Cada decisão segue o formato Decisão / Racionalidade / Alternativas consideradas.

---

## D1. Formato de módulo: CommonJS (não ESM)

**Decisão**: a biblioteca permanece **CommonJS** (`"type": "commonjs"`), com TypeScript compilando para CJS; imports são `import ... from '...'` no código-fonte TS e o build resolve para `require`.

**Racionalidade**:
- O prompt original pede ESM, mas o repositório atual é CJS e a constituição (Princípio de runtime alvo) exige Node.js com CommonJS conforme `package.json` — decisão já registrada como FR-010 do spec após confirmação do usuário (opção A).
- Zero fricção: nada no fluxo depende de ESM; o SDK MCP instalado distribui **ambos** os formatos (`exports`: `import` → `dist/esm`, `require` → `dist/cjs`), verificado em `node_modules/@modelcontextprotocol/sdk/package.json`.
- Exemplo Express também em CJS, consistente com o repositório.

**Alternativas consideradas**: dual CJS+ESM (mais build/complexidade sem demanda real — viola YAGNI); migração total para ESM (mudaria `package.json`, config Jest e exigiria emenda constitucional).

---

## D2. Versão e surface da API do SDK MCP

**Decisão**: usar as APIs **modernas** `McpServer.registerTool(name, config, callback)` e `McpServer.registerResource(name, uriOrTemplate, config, readCallback)` do `@modelcontextprotocol/sdk` **^1.32.3** (versão já instalada).

**Racionalidade**:
- Verificado localmente em `dist/esm/server/mcp.d.ts`: os métodos legados `tool()`, `resource()` e `registerPrompt()` estão **`@deprecated`** — anotar isso explicitamente no código para futuras migrações.
- `registerResource` tem duas sobrecargas: URI estática (`string`) com `ReadResourceCallback`, e `ResourceTemplate` com `ReadResourceTemplateCallback(uri, vars)`. O SDK exige a chave `list` nos templates (passar `undefined` quando as instâncias são ilimitadas).
- Ferramentas aceitam **raw shape** de zod (`Record<string, ZodType>`) via compatibilidade interna — não é obrigatório embrulhar com `z.object()` manualmente.

**Alternativas consideradas**: APIs legadas (`tool`/`resource`) — rejeitadas por estarem depreciadas; aguardar SDK v2 — fora do escopo e sem necessidade.

---

## D3. Validação de entradas: zod v4 + raw shapes (sem zod-to-json-schema próprio)

**Decisão**: gerar schemas de validação em **zod 4.x** (já presente no `node_modules`, versão 4.6.7) como *raw shapes* (`{ campo: z.string().optional() }`) passados a `registerTool`; mapear tipos GraphQL → zod conforme tabela do contrato [schema-mapping.md](./contracts/schema-mapping.md).

**Racionalidade**:
- O SDK declara `zod: "^3.25 || ^4.0"` como peer/compat e converte shapes para JSON Schema internamente (`normalizeRawShapeSchema`/`standardSchemaToJsonSchema`) — não precisamos de conversor manual para o lado do cliente.
- zod cobre nativamente os requisitos do spec (FR-004): obrigatoriedade (`.optional()` vs required), listas (`z.array`), nulabilidade (`.nullable()`), enums (`z.enum`) e defaults (`.default()`).
- Constituir zod como dependência direta da biblioteca deixa explícito seu papel no fluxo principal (Princípio IV: papel claro por dependência adicionada).

**Alternativas consideradas**: JSON Schema puro sem validador runtime (sem enforcement real); `valibot`/ArkType (mesma capacidade, ecossistema menor aqui); zod v3 (instalação atual é v4 — forçar downgrade seria regressão).

---

## D4. Estratégia de mapeamento inspirada em `graphql-2-json-schema` — reimplementada, não dependenciada

**Decisão**: **não** adicionar `graphql-2-json-schema` como dependência; as regras do pacote de referência são reimplementadas diretamente sobre a introspecção/AST do `graphql` ^17 e documentadas em [contracts/schema-mapping.md](./contracts/schema-mapping.md).

**Racionalidade** (pesquisa no repositório charlypoly/graphql-to-json-schema, v0.10.0):
- O pacote percorre a **introspecção** (`getIntrospectionQuery`) e mapeia: escalares → primitivos; `ID` → `string` (opção `idTypeMapping`); enums → `{ enum: [...] }` com descrições por valor; unions → `oneOf`; input types com defaults → propriedade `default`; listas aninhadas → `array` de itens; obrigatório vs opcional via `required[]`.
- Suas opções relevantes (`ignoreInternals`, `nullableArrayItems: true` recomendado, `idTypeMapping`) são traduzidas para regras explícitas do nosso mapeamento — por exemplo, elementos de lista nullable são representados como `z.array(z.X().nullable())`, seguindo a recomendação futura do próprio pacote.
- Reimplementar sobre o tipo AST nativo (`GraphQLNamedType`/`GraphQLInputValue`) dispensa uma rodada intermediária de introspecção e mantém rastreabilidade direta schema→artefato (Princípio I da constituição).

**Alternativas consideradas**: dependência direta do pacote (viola YAGNI + sai do controle das regras de nomeação/URI do MCP); usar `graphql-tools`/`mercurius`-like solutions (pesadas para o escopo).

---

## D5. Modelo de execução das operações (queries/mutations)

**Decisão**: cada campo de `Query`/`Mutation` vira uma **tool MCP** cujo callback constrói um documento GraphQL a partir dos argumentos validados e o executa com `graphql()` do pacote `graphql`, contra o mesmo schema registrado na instância local — os resolvers já presentes no schema (ex.: criado via `mergeSchemas`/mapa de resolvers) fazem o trabalho. Nenhum HTTP client é criado pela biblioteca.

**Racionalidade**:
- O prompt define a API mínima como `{ schema, mcpServer }` — não há endpoint GraphQL externo nem factory de executor na superfície pública; executar localmente contra o schema é a única interpretação que preserva esse contrato e permanece determinística/auditável (Princípio I).
- Falhas de execução são propagadas como erros estruturados (FR-008), sem stack trace ao cliente.

**Alternativas consideradas**: exigir um `execute` opcional injetado no Options (violaria a API mínima do prompt, mas **fica registrado como extensão futura natural** caso o schema venha de origem remota); delegar execução a HTTP fetch genérico (acopla a biblioteca a deployments específicos).

---

## D6. Transporte stateless (StreamableHTTPServerTransport)

**Decisão**: a biblioteca **não instancia transporte** — só registra recursos/tools no `McpServer`. O modo stateless é responsabilidade do consumidor e fica demonstrado no exemplo Express: `new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })` + transport novo por request (evita colisão de request IDs entre clientes distintos), `response.on('close', () => transport.close())`.

**Racionalidade**: verificado na documentação oficial do SDK (`examples/README.md`: "sessionIdGenerator set to undefined" habilita stateless). Separar registro (biblioteca) de transporte (aplicação) mantém a API mínima e o exemplo fiel ao setup de referência do prompt.

**Alternativas consideradas**: embutir bootstrap Express na biblioteca (viola YAGNI e acopla framework); sessão persistente (contradiz requisito 4 / FR-007).

---

## D7. Esquema de URI dos resources e nomes estáveis

**Decisão**: URIs em scheme próprio `graphql://` com templates quando há elemento identificável no tipo:
- Tipagem/overview do schema → resource estático (`graphql://schema`, `graphql://types/{typeName}`).
- Campos de query acessíveis por identificador (ex.: `todo(id: ID!)`) → `ResourceTemplate('graphql://todos/{id}')` com `list: undefined` se não houver enumerável.
- Nome do resource/tool = nome GraphQL do campo/tipo, normalizado em kebab-case estável; colisão de nomes resolvida por sufixo determinístico ordinal (documentado no contrato). Renomear publicado = MAJOR (constituição).

**Racionalidade**: o MCP não exige scheme específico, mas URIs namespaced evitam conflito com outras ferramentas do mesmo servidor e tornam a derivação nome→schema rastreável e estável.

**Alternativas consideradas**: URIs planas sem namespace (risco de colisão entre múltiplos bridges num mesmo `McpServer`); manter nomes GraphQL cruos em resources (alguns caracteres são válidos no GraphQL mas ruins em URIs — normalização determinística resolve).

---

## D8. Pré-condição bloqueante: criar `tsconfig.json`

**Decisão**: o plano de tarefas deve iniciar com a criação de `tsconfig.json` (`module: commonjs`, `target` alinhado ao Node mínimo do SDK, `strict: true`, `esModuleInterop`, `types: ["jest", "node"]`, saída em `dist/`).

**Racionalidade**: verificado — não há tsconfig no repo; hoje `npm run build` falha (exit 1) e os testes não compilam (`TS2593: Cannot find name 'describe'`). Sem isso, o ciclo TDD exigido pela constituição não é executável.

**Alternativas consideradas**: nenhum — é pré-requisito mecânico do toolchain existente; não há alternativa viável além de criar o arquivo.

---

## D9. Cobertura e estrutura de testes (harness existente)

**Decisão**: testes co-localizados em `src/**/__tests__/*.test.ts` (ou arquivos `*.test.ts` ao lado do código), já que o `testRegex` do package.json **não captura** um diretório `tests/` de topo; respeitar threshold global 95% (statements/branches/functions/lines); contratos de mapeamento viram testes de contrato por tipo GraphQL (escalar, enum, lista, input com default, union/interface).

**Racionalidade**: verificado em `package.json` (`jest.testRegex`) e exigência da constituição (Princípio III: testes antes da implementação + testes de contrato para toda ferramenta derivada do schema).

**Alternativas consideradas**: mover os tests para `tests/` e ajustar testRegex — desnecessário; co-localização já funciona com a config atual.

---

## D10. Express como devDependency apenas

**Decisão**: `express` entra em **devDependencies**; o exemplo (`examples/express-server.ts`) é o único consumidor. A biblioteca em runtime não importa express.

**Racionalidade**: YAGNI — papel claro e mínimo; consumidores da biblioteca escolhem seu próprio framework/transporte. Verificado que express já está no `node_modules` (provavelmente via toolchain local).

**Alternativas consideradas**: dependência de runtime (inflaria instalação de todos os consumidores); exemplo em `node:http` puro (funcciona, mas o prompt pede Express explicitamente).

---

## Síntese das incógnitas resolvidas

| Incógnita no Contexto Técnico | Resolução |
|-------------------------------|-----------|
| Formato ESM vs CommonJS | D1 — CommonJS (FR-010) |
| Surface da API MCP (versão 1.x vs 2.x) | D2 — APIs `registerTool`/`registerResource` do SDK ^1.32.3 instalado |
| Biblioteca de validação e versão do zod | D3 — zod v4 raw shapes, conversão JSON Schema delegada ao SDK |
| Reimplementar vs dependenciar mapeamento de referência | D4 — reimplementar sobre AST `graphql` ^17 |
| Como as tools executam operações GraphQL | D5 — `graphql()` local contra o schema registrado |
| Quem instancia o transporte stateless | D6 — consumidor (exemplo Express documenta o padrão) |
| Convenção de URIs/nomes determinísticos | D7 — scheme `graphql://` + normalização documentada no contrato |
| Build ausente (tsconfig) | D8 — criar como pré-requisito bloqueante |

Nenhum item permanece como NEEDS CLARIFICATION. Fase 1 pode prosseguir.
