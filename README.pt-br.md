# graphql-schema-to-mcp

[![en](https://img.shields.io/badge/lang-en-red.svg)](README.md) [![pt-br](https://img.shields.io/badge/lang-pt--br-green.svg)](README.pt-br.md)

Leia este documento em outros idiomas: [🇺🇸 English](README.md) | [🇧🇷 Português (pt-BR)](README.pt-br.md)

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
- **Entradas validadas**: os tipos de argumentos são convertidos para uma forma de entrada JSON
  Schema (escalares, enums, listas, non-nulls, padrões SDL). Argumentos omitidos passam adiante,
  de modo que os próprios padrões SDL do GraphQL se apliquem.
- **Execução**: cada chamada de ferramenta executa o documento `query`/`mutation` correspondente
  contra seu esquema e retorna `JSON.stringify(data)` como conteúdo de texto (erros do GraphQL
  aparecem no mesmo payload, em vez de vazar stack traces).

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

app.post('/mcp', (req, res) => {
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
`apolloMcpPlugin()` registra um **listener dedicado sem estado** que serve as tools e resources MCP
derivadas do MESMO schema em `POST /mcp`:

```ts
import { ApolloServer } from '@apollo/server';
import { startStandaloneServer } from '@apollo/server/standalone';
import { apolloMcpPlugin } from 'graphql-schema-to-mcp';

const server = new ApolloServer({
  schema,
  plugins: [
    apolloMcpPlugin({
      port: 3001, // listener MCP dedicado (default: 3001)
      serverName: 'meu-app', // nome reportado pelo McpServer interno
      // serverVersion: '1.2.3', // default: versão deste pacote
    }),
  ],
});

const { url } = await startStandaloneServer(server, { listen: { port: 4000 } });
```

Garantias (contrato normativo em
[`specs/004-apollo-server-plugin/contracts/apollo-plugin.md`](specs/004-apollo-server-plugin/contracts/apollo-plugin.md)):

- **Opt-in, zero efeitos colaterais**: construir a fábrica sem passá-la em `plugins` não abre porta
  nenhuma. Consumidores desta biblioteca nunca precisam do Apollo instalado — `src/` não importa
  `@apollo/server` em nenhuma forma (verificado por teste de guard estático).
- **Ciclo de vida entregue pelo Apollo**: o listener sobe no `serverWillStart` e é drenado/parado no
  shutdown — as portas GraphQL e MCP são liberadas juntas.
- **Mesmo mapeamento, mesmo transporte**: cada request recebe transporte + `McpServer` novos em
  estado zero construídos pelo `schemaToMcp`, portanto a descoberta tem paridade exata com as regras
  de mapeamento da biblioteca e entrada inválida produz o envelope canônico de uma linha (sem stack
  traces).
- **Limitação conhecida**: hot reload de mudanças no schema não é suportado — reinicie o processo
  para pegar edições no schema (fora do escopo mínimo desta feature, deliberadamente).

Uma versão completa e executável está em [`examples/apollo-server/`](examples/apollo-server/).

### Exemplos executáveis

O diretório [`examples/`](examples/) contém três histórias autoverificáveis — cada par `server.ts`
+ `client.ts` executa ponta a ponta, e o cliente sai com código diferente de zero em qualquer
divergência:

| História | O que demonstra | Como executar |
| --- | --- | --- |
| [`quickstart-stdio/`](examples/quickstart-stdio/) | Servidor stdio mínimo; descoberta + chamadas de ferramentas (incl. padrões SDL) | `npm run example` |
| [`express-http/`](examples/express-http/) | Servidor MCP Streamable HTTP sem estado no Express | terminal 1: `npm run example:http:server`<br>terminal 2: `npm run example:http:client` |
| [`apollo-server/`](examples/apollo-server/) | Apollo Server v6 hospeda o GraphQL; o plugin opt-in expõe tools/resources MCP em porta dedicada com ciclo de vida entregue pelo Apollo | terminal 1: `npm run example:apollo`<br>terminal 2: `npm run example:apollo:client` |

Eles compilam via `tsconfig.examples.json` (saída em `dist-examples/`) e importam a biblioteca
diretamente de `src/`, portanto não é necessário nenhum passo de empacotamento.

## Stack

- **Runtime**: Node.js, módulos CommonJS (`"type": "commonjs"` no `package.json`). Não há campo
  `engines`; as dependências atuais exigem Node `^22 || ^24 || >=26`.
- **Linguagem**: TypeScript, compilado para `dist/` (veja [Primeiros passos](#primeiros-passos)).
- **Dependências** (`graphql-schema-to-mcp` em si): `graphql`, `@modelcontextprotocol/server`,
  `@modelcontextprotocol/client`, `zod`.
- **Dependências de desenvolvimento**: Jest + ts-jest + TypeScript; `express`,
  `@modelcontextprotocol/node` (wrapper do transporte Node) e `@apollo/server` são usados apenas
  pelos exemplos/testes — nunca no runtime do pacote publicado.

## Compatibilidade com GraphQL-JS

- **Faixa suportada**: `graphql >=16 <18`, declarada no campo `dependencies` do pacote; a série
  mínima aceita é 16.x.
- **Séries validadas** (suíte completa executada em instalação isolada por série, 100% de aprovação
  com cobertura ≥95%): **16** (validada em 16.15.0) e **17** (validada em 17.1.0). A lista é fechada:
  uma nova série entra apenas após validação pela matriz de CI
  (`.github/workflows/test-matrix.yml`).
- Versões **anteriores à 16 não são suportadas**. Atenção: o npm não rejeita uma instalação fora da
  faixa de forma ruidosa — comportamento medido (npm 11.x) é resolução bem-sucedida que pode montar uma
  segunda cópia aninhada do graphql ao lado da sua, configuração fora da faixa sem garantia de
  contrato. Alinhe seu `graphql` para `>=16 <18` antes de instalar este pacote. Não existe
  verificação de versão em runtime.
- Os **examples** executáveis permanecem pinados na série atual (17): o tsconfig deles resolve os
  tipos do GraphQL via `index.d.mts`, declaração que não existe em graphql@16.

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
| `npm run example:apollo` | Compila os exemplos e executa Apollo Server v6 + o plugin MCP (GraphQL em 4000, MCP em 3001; sobrescreva com `GRAPHQL_PORT`/`MCP_PORT`) |
| `npm run example:apollo:client` | Executa o cliente que verifica paridade de descoberta + uma chamada real contra o schema hospedado pelo Apollo |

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
  tradução.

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
