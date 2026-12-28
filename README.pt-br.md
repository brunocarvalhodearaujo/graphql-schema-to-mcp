# graphql-schema-to-mcp

[![en](https://img.shields.io/badge/lang-en-red.svg)](README.md) [![pt-br](https://img.shields.io/badge/lang-pt--br-green.svg)](README.pt-br.md)

Leia este documento em outros idiomas: [🇺🇸 English](README.md) | [🇧🇷 Português (pt-BR)](README.pt-br.md)

[![npm version](https://badge.fury.io/js/graphql-schema-to-mcp.svg)](http://badge.fury.io/js/graphql-schema-to-mcp)
[![License](https://img.shields.io/npm/l/graphql-schema-to-mcp.svg)](https://www.npmjs.com/package/graphql-schema-to-mcp) 
[![npm](https://img.shields.io/npm/dt/graphql-schema-to-mcp.svg)](https://www.npmjs.com/package/graphql-schema-to-mcp)

Ponte que expõe esquemas GraphQL como ferramentas para clientes de
[Model Context Protocol](https://modelcontextprotocol.io/). A ideia é que cada ferramenta MCP
seja derivada deterministicamente dos campos Query/Mutation de um esquema GraphQL, com entradas
validadas por JSON Schema derivado dos tipos GraphQL.

## Uso

A API pública tem um único ponto de entrada: `schemaToMcp()`. Passe a ele seu `GraphQLSchema` e
um `McpServer`, e cada campo Query/Mutation se torna uma ferramenta MCP — sem declarações manuais
de ferramentas.

### Quickstart (stdio)

```ts
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { graphql } from 'graphql';
import { schemaToMcp } from 'graphql-schema-to-mcp';

const schema = graphql`... or buildSchema(...) ...`; // seu esquema GraphQL, com resolvers

const mcpServer = new McpServer({ name: 'my-bridge', version: '1.0.0' });
schemaToMcp({ schema, mcpServer });

await mcpServer.connect(new StdioServerTransport());
```

Pronto. Qualquer cliente MCP conectado via stdio descobrirá uma ferramenta por campo de
Query/Mutation.

### O que `schemaToMcp()` faz

- **Derivação**: cada campo dos tipos raiz `Query` e `Mutation` é registrado como uma ferramenta
  MCP (campos internos prefixados com `__` são ignorados). O esquema em si nunca é modificado.
- **Nomes determinísticos**: os nomes das ferramentas seguem kebab-case (`createTodo` →
  `create-todo`). Colisões são resolvidas deterministicamente com sufixos ordinais (`-2`, `-3`, …)
  em ordem de visita estável (mapa de tipos percorrido alfabeticamente), de modo que o mesmo
  esquema sempre produza as mesmas ferramentas.
- **Descrições preservadas**: docstrings SDL viram descrições de ferramentas; campos sem uma
  recebem um fallback como `Query: greet` / `Mutation: createTodo`.
- **Entradas validadas**: cada argumento é validado contra um schema zod derivado dos tipos
  GraphQL (escalares, enums, listas, non-nulls, padrões SDL) *antes* da execução — uma chamada
  inválida falha com envelope estruturado `INVALID_INPUT` apontando o campo problemático, em vez
  de chegar a um resolver. Argumentos omitidos recorrem aos seus padrões SDL.
- **Execução**: cada chamada de ferramenta executa o documento `query`/`mutation` correspondente
  contra seu esquema e retorna `JSON.stringify(data)` como conteúdo de texto. Falhas do GraphQL
  nunca vazam stack traces ou mensagens brutas de resolver: elas aparecem como envelope de uma
  linha com `isError: true` (`[graphql-schema-to-mcp] EXECUTION_ERROR: ...`; os códigos são o
  conjunto fechado `INVALID_INPUT`, `SCHEMA_ERROR`, `EXECUTION_ERROR`, `REGISTRATION_CONFLICT`).
- **Catálogo de tipos e URIs de resources**: tipos object, enum, union e interface também são
  publicados como MCP resources em `graphql://types/<name>`; tipos com um campo `id: ID!` mais uma
  query correspondente de `ID!` único ganham templates parametrizados (`graphql://todos/{id}`),
  com enumeração de lista quando existe query equivalente.

As regras normativas por trás deste resumo vivem em
[`specs/001-schema-to-mcp/contracts/schema-mapping.md`](specs/001-schema-to-mcp/contracts/schema-mapping.md);
o contrato do envelope de erros é especificado em [`error-contract.md`](specs/001-schema-to-mcp/contracts/error-contract.md)
e a superfície da API pública em [`public-api.md`](specs/001-schema-to-mcp/contracts/public-api.md).

### Exemplo de ferramentas de um schema de demonstração

Dado este SDL:

```graphql
type Todo {
  id: ID!
  title: String!
  completed: Boolean!
}

type Query {
  """Returns a personalized greeting."""
  greet(name: String!): String!
  todo(id: ID!): Todo
}

type Mutation {
  createTodo(title: String!, completed: Boolean = false): Todo
}
```

...um cliente vê três ferramentas: `greet`, `todo` (de Query) e `create-todo` (de Mutation, com
`completed` tendo padrão `false`). Chamá-las funciona como você espera do GraphQL — a ponte apenas
traduz chamadas de ferramenta MCP em execução GraphQL parametrizada.

### Transporte HTTP (Express)

Para pontes remotas, monte o servidor em qualquer transporte HTTP suportado pelo SDK MCP — por
exemplo um endpoint Streamable HTTP sem estado:

```ts
import express from 'express';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import { McpServer } from '@modelcontextprotocol/server';
import { schemaToMcp } from 'graphql-schema-to-mcp';

const schema = /* seu esquema GraphQL */;
const app = express();
app.use(express.json());

app.post('/mcp', async (req, res) => {
  try {
    const transport = new NodeStreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // stateless mode
      enableJsonResponse: true,
    });
    res.on('close', () => void transport.close());

    const mcpServer = new McpServer({ name: 'my-bridge', version: '1.0.0' });
    schemaToMcp({ schema, mcpServer });

    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch {
    res.status(500).end()
  }
});

app.listen(3000);
```

Uma versão completa e executável (com um cliente autoverificável) está em
[`examples/express-http/`](examples/express-http/).

### Apollo Server (plugin opt-in)

Se seu app já hospeda GraphQL com Apollo Server, você não precisa construir a ponte HTTP à mão:
`apolloMcpPlugin()` anexa o endpoint MCP (`POST /mcp`, Streamable HTTP sem estado) a **um
`http.Server` que você fornece**, servindo as tools e resources derivadas do MESMO schema via
`schemaToMcp`. Desde a feature 006 o plugin não abre mais porta dedicada — criar e vincular o
servidor é sempre responsabilidade do chamador:

```ts
import http from 'node:http';
import { ApolloServer } from '@apollo/server';
import { startStandaloneServer } from '@apollo/server/standalone';
import { apolloMcpPlugin, type ApolloMcpContextFactory } from 'graphql-schema-to-mcp';

// Factory de contexto por requisição (feature 005): recebe o IncomingMessage bruto de cada
// POST /mcp aceito e devolve o valor que deve virar o contexto GraphQL daquela requisição.
const buildContext: ApolloMcpContextFactory = (req) => ({ token: req.headers['x-token'] });

// O chamador CRIA e POSSE este servidor: escolha porta/host e feche-o quando terminar —
// o plugin nunca vincula nem fecha por você.
const mcpServer = http.createServer();
await new Promise<void>((resolve) => mcpServer.listen(3001, resolve)); // sua porta de escolha

const server = new ApolloServer({
  schema,
  plugins: [
    apolloMcpPlugin({
      httpServer: mcpServer, // OBRIGATÓRIO — a única forma de hospedar o endpoint MCP
      serverName: 'meu-app', // nome reportado pelo McpServer interno
      context: buildContext, // opcional — omita para o comportamento pré-feature
      // serverVersion: '1.2.3', // default: versão deste pacote
    }),
  ],
});

const { url } = await startStandaloneServer(server, { listen: { port: 4000 } });
```

Garantias (contrato normativo em
[`specs/006-external-httpserver/contracts/external-httpserver-plugin.md`](specs/006-external-httpserver/contracts/external-httpserver-plugin.md),
G-E1..G-E7; ele substitui as garantias de serviço do contrato 004, enquanto o contrato de contexto
da feature 005 permanece integralmente vigente):

- **Opt-in, zero efeitos colaterais**: construir a fábrica não faz nada — todo efeito começa apenas
  no `serverWillStart`. Options inválidas (incluindo um `{ port }` obsoleto) lançam síncronamente
  no momento da chamada da fábrica com o envelope canônico, antes de qualquer efeito.
- **O servidor continua sendo seu**: o plugin nunca chama `listen()` nem `close()` no seu
  `http.Server` — porta, host, TLS e encerramento são exclusivamente seus. O shutdown é gracioso:
  `drainServer()` resolve somente após as trocas `POST /mcp` em voo concluírem (requisições aceitas
  nunca são abortadas), e os handlers de shutdown são idempotentes.
- **Rotas existentes intocadas**: qualquer requisição cujo caminho não seja exatamente `/mcp` é
  repassada aos listeners `'request'` originais do seu servidor, na ordem original, com o
  comportamento exato pré-anexão (caminhos desconhecidos como `/mcp/x` não são interceptados quando
  há um handler).
- **Rejeição determinística de duplicatas**: anexar uma segunda instância do plugin a um servidor
  que já tem `/mcp` anexado aborta o startup dessa instância com `SCHEMA_ERROR` canônico
  (`field=httpServer`) — sem dupla execução, sem ordem não-determinística de handlers.
- **Mesmo mapeamento, mesmo transporte**: cada requisição recebe transporte + `McpServer` novos em
  estado zero construídos pelo `schemaToMcp`, portanto a descoberta tem paridade exata com as regras
  de mapeamento da biblioteca e entrada inválida produz o envelope canônico de uma linha (sem stack
  traces). O comportamento do `POST /mcp` é idêntico ao que a feature 004 estabelecia.
- **Limitação conhecida**: hot reload de mudanças no schema não é suportado — reinicie o processo
  para pegar edições no schema (fora do escopo mínimo desta feature, deliberadamente).

> **Mudança incompatível (MAJOR, feature 006)**: a opção `port` foi removida da superfície pública
> — não existe fallback que abra porta. Consumidores TypeScript falham em compile-time; chamadas
> JavaScript sem tipos que passem `{ port }` recebem `SCHEMA_ERROR` canônico síncrono
> (`field=port`) com mensagem de migração acionável apontando `httpServer`. Migre criando seu
> próprio `http.Server`, vinculando-o onde você quer que `/mcp` seja servido, e passando-o como
> `httpServer`.

Uma versão completa e executável está em [`examples/apollo-server/`](examples/apollo-server/) — o
cliente envia um header `x-token` e verifica o eco do resolver (mais uma conexão de controle sem
header).

### Contexto por requisição (`context`, feature 005)

A opção opcional `context` se comporta como o middleware do Express: uma factory por requisição
cujo resultado vira o contexto GraphQL para **todas** as tools e resources executadas durante essa
única requisição HTTP. Contrato em
[`specs/005-apollo-plugin-context/contracts/plugin-context.md`](specs/005-apollo-plugin-context/contracts/plugin-context.md):

- **Computado uma vez por requisição**: com `context` declarado, a factory é invocada exatamente
  uma vez por `POST /mcp` aceito (após os guardas de rota/método e a validação do corpo JSON, antes
  da criação do transporte/McpServer). Factories síncronas e assíncronas são suportadas (o resultado
  é aguardado). Omiti-la mantém exatamente o comportamento pré-feature — nenhum contexto "fantasma"
  é inventado.
- **Isolado entre requisições**: requisições concorrentes nunca compartilham nem cruzam valores de
  contexto; cada uma recebe seu próprio valor computado.
- **Falha rápida, sem vazamento**: um `context` que não seja função lança o envelope canônico
  `SCHEMA_ERROR` (`field=context`) no momento da chamada da fábrica — antes de qualquer coisa ser
  anexada ao seu servidor. Se a factory em si falhar, o cliente recebe apenas um envelope
  `EXECUTION_ERROR` de mensagem fixa; o que o erro carregar (tokens são o caso típico) nunca é
  logado nem exposto.

O tipo da factory é exportado como `ApolloMcpContextFactory` para que consumidores TypeScript
tipem seu valor de contexto com precisão.

### Exemplos executáveis

O diretório [`examples/`](examples/) contém três histórias autoverificáveis — cada par `server.ts`
+ `client.ts` executa ponta a ponta, e o cliente sai com código diferente de zero em qualquer
divergência:

| História | O que demonstra | Como executar |
| --- | --- | --- |
| [`quickstart-stdio/`](examples/quickstart-stdio/) | Servidor stdio mínimo; descoberta + chamadas de ferramentas (incl. padrões SDL) | `npm run example` |
| [`express-http/`](examples/express-http/) | Servidor MCP Streamable HTTP sem estado no Express | terminal 1: `npm run example:http:server`<br>terminal 2: `npm run example:http:client` |
| [`apollo-server/`](examples/apollo-server/) | Apollo Server v6 hospeda o GraphQL; o plugin opt-in anexa tools/resources MCP a um `http.Server` do chamador, com ciclo de vida entregue pelo Apollo e contexto `x-token` por requisição ecoado por um resolver | terminal 1: `npm run example:apollo`<br>terminal 2: `npm run example:apollo:client` |

Eles compilam via `tsconfig.examples.json` (saída em `dist-examples/`) e importam a biblioteca
diretamente de `src/`, portanto não é necessário nenhum passo de empacotamento.

## Stack

- **Runtime**: Node.js, módulos CommonJS (`"type": "commonjs"` no `package.json`). Não há campo
  `engines`; as dependências atuais exigem Node `^22 || ^24 || >=26`.
- **Linguagem**: TypeScript, compilado para `dist/` (veja [Primeiros passos](#primeiros-passos)).
- **Dependências de peer** (`graphql-schema-to-mcp` em si): `graphql`, `@modelcontextprotocol/server`,
  `@modelcontextprotocol/client`, `@modelcontextprotocol/node` (transporte Node Streamable HTTP),
  `zod` e `@apollo/server` — declaradas em `peerDependencies` para que o app hospedeiro mantenha uma
  única cópia compartilhada (sem instâncias duplicadas de `graphql`). Nota: `@apollo/server` é
  necessário apenas para **tipos** —
  `src/` o importa exclusivamente como tipos em `src/apollo/plugin.ts` (apagado em compile-time;
  pinado pelo guard estático em `src/apollo/optin.spec.ts`), então o bundle publicado mantém zero
  dependência de valor dele. Consumidores nunca precisam do Apollo instalado para usar a ponte em
  si.
- **Dependências de desenvolvimento**: Jest + ts-jest + TypeScript; `express` é usado apenas pelos
  exemplos/testes — nunca no runtime do pacote publicado.

## Compatibilidade com GraphQL-JS

- **Faixa suportada**: `graphql >=16 <18`, declarada no campo `peerDependencies` do pacote; a série
  mínima aceita é 16.x.
- **Séries validadas** (suíte completa executada em instalação isolada por série, 100% de aprovação
  com cobertura ≥95%): **16** (validada em 16.15.0) e **17** (validada em 17.1.0). A lista é fechada:
  uma nova série entra apenas após validação pela matriz de CI
  (`.github/workflows/test-matrix.yml`).
- Versões **anteriores à 16 não são suportadas**. Como `graphql` é declarado como dependência de peer
  (`>=16 <18`), uma instalação fora da faixa agora falha a resolução de forma ruidosa (conflito
  ERESOLVE do npm) em vez de montar silenciosamente uma segunda cópia aninhada do graphql ao lado da
  sua — a menos que o consumidor ignore a resolução com `--legacy-peer-deps`, que restaura o
  comportamento antigo de dupla instalação silenciosa. Alinhe seu `graphql` para `>=16 <18` antes de
  instalar este pacote. Não existe verificação de versão em runtime.
- Os **examples** executáveis permanecem pinados na série atual (17): o tsconfig deles resolve os
  tipos do GraphQL via `index.d.mts`, declaração que não existe no graphql@16.

## Primeiros passos

```bash
npm install
```

| Script                 | O que faz                                                     |
| ---------------------- | ------------------------------------------------------------- |
| `npm run build`        | Compila `src/` para `dist/` (declarações + source maps)       |
| `npm test`             | `jest --runInBand --no-cache --forceExit --coverage`          |
| `npm run build:example`| Compila `examples/` para `dist-examples/`                     |
| `npm run example`      | Compila os exemplos e executa o quickstart stdio (servidor + cliente) |
| `npm run example:http:server` | Executa o servidor MCP HTTP no Express (porta 3000, sobrescreva com `PORT`) |
| `npm run example:http:client` | Executa o cliente HTTP que verifica o servidor        |
| `npm run example:apollo` | Compila os exemplos e executa Apollo Server v6 + o plugin MCP anexado a um `http.Server` do chamador (GraphQL em 4000, MCP em 3001; sobrescreva com `GRAPHQL_PORT`/`MCP_PORT`) |
| `npm run example:apollo:client` | Executa o cliente que verifica paridade de descoberta, uma chamada real e o eco do contexto `x-token` por requisição contra o schema hospedado pelo Apollo |

## Testes

A configuração do Jest vive dentro de `package.json` (não há arquivo `jest.config.*`). Detalhes:

- **Onde colocar testes**: o regex de descoberta é `(test|src|__test__)/.*\.(spec|test)\.(js|ts)$`.
  Um diretório `tests/` de nível superior **não** é detectado; use `src/`, `test/` ou
  `__test__/`.
- **Cobertura mínima de 95%** em statements, branches, functions e lines
  (`coverageThreshold.global`). Cobertura parcial reprova a suíte inteira.
- `resetMocks: true` e `clearMocks: true` são globais — reconfigure mocks dentro de cada teste;
- `testTimeout: 30000`;
- o reporter `jest-junit` gera `junit.xml` (já gitignored), assim como `coverage/`.

## Desenvolvimento orientado a especificações (Spec Kit)

O projeto usa [Spec Kit](https://github.com/github/spec-kit) com integração OpenCode. O fluxo
completo (`specify → plan → tasks → implement`) tem portas de revisão manuais entre as etapas:

| Etapa              | Comando               | Saída principal                                          |
| ------------------ | --------------------- | -------------------------------------------------------- |
| Specify            | `/speckit.specify`    | `specs/NNN-<slug>/spec.md`                              |
| Clarify            | `/speckit.clarify`    | atualiza a especificação                                |
| Plan               | `/speckit.plan`       | `plan.md`, `research.md`, `data-model.md`, `quickstart.md` |
| Manage tasks       | `/speckit.tasks`      | `specs/NNN-<slug>/tasks.md`                             |
| Analyze consistency| `/speckit.analyze`    | relatório não destrutivo entre os artefatos             |
| Implement          | `/speckit.implement`  | código, seguindo `tasks.md`                             |

As definições dos comandos vivem em `.opencode/commands/` e os scripts de suporte em
`.specify/scripts/bash/`. A numeração de features é **sequencial** — toda nova feature vira
`specs/NNN-<slug>/`. Os contratos sob `contracts/` (API pública, mapeamento de esquema) são a
referência normativa para o comportamento.

## Princípios do projeto

A fonte normativa é a constituição em [`.specify/memory/constitution.md`](.specify/memory/constitution.md),
que tem precedência sobre outras convenções em caso de conflito. Resumo dos quatro princípios:

1. **Esquema GraphQL como única fonte de verdade** — toda ferramenta MCP deve ser derivada do
   esquema e rastreável até ele, com mapeamento documentado e determinístico.
2. **Conformidade com o protocolo MCP** — entradas validadas por JSON Schema derivado dos tipos
   GraphQL; erros estruturados sem vazar stack traces ou credenciais para o cliente.
3. **TDD obrigatório (inegociável)** — ciclo red → green → refactor em toda implementação,
   incluindo testes de contrato para ferramentas derivadas do esquema.
4. **Simplicidade e dependências mínimas (YAGNI)** — nenhuma capacidade além do propósito central
   da ponte sem justificativa documentada; toda dependência externa deve ter um papel claro no
   fluxo principal.

Restrições adicionais relevantes: segredos (tokens GraphQL, API keys) apenas via variáveis de
ambiente ou configuração local fora do controle de versão, e nomes de ferramentas/recursos
publicados são estáveis — renomeá-los é tratado como mudança incompatível (MAJOR).

## Idioma

- **English**: fonte deste documento (`README.md`) e dos artefatos narrativos daqui em diante.
- **Português (pt-BR)**: este arquivo, mantido manualmente como tradução espelho do `README.md`.
  O `README.md` permanece a fonte da verdade; ao alterar o conteúdo em inglês, atualize também a
  tradução. O padrão de badges segue
  [`jonatasemidio/multilanguage-readme-pattern`](https://github.com/jonatasemidio/multilanguage-readme-pattern)
  (nomeação de arquivos por tags de idioma W3C/IANA).

Identificadores no código (variáveis, classes, funções, endpoints) e IDs técnicos como `FR-001`,
`SC-001`, `T001` permanecem em inglês / formato padrão.

Nota: anteriormente, artefatos narrativos e comentários de código eram escritos em português do
Brasil; essa regra foi substituída — o inglês passa a assumir. Os IDs técnicos permanecem na forma
original de qualquer modo. Note também que alguns arquivos existentes (incluindo artefatos antigos
do Spec Kit sob `.specify/presets/`) ainda trazem texto em pt-BR.

Formatação padrão do editor (veja [`.editorconfig`](.editorconfig)): 2 espaços, final de linha
`LF`, sem espaço à direita, nova linha no fim do arquivo.

## Licença

O campo `license` no `package.json` indica **ISC**. O arquivo `LICENSE` referenciado nos cabeçalhos
das fontes ainda não existe no repositório.

## Contribuindo

Todo novo trabalho entra pelo fluxo Spec Kit, com TDD e as portas de revisão descritas acima. Veja
[`.specify/memory/constitution.md`](.specify/memory/constitution.md) para as regras de emenda da
constituição (MAJOR/MINOR/PATCH).

## Autor

Bruno Carvalho de Araujo — <brunocarvalhoderaraujo@gmail.com>

## Referências e inspiração

- [charlypoly/graphql-to-json-schema](https://github.com/charlypoly/graphql-to-json-schema)
