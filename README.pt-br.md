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

### Exemplos executáveis

O diretório [`examples/`](examples/) contém duas histórias autoverificáveis — cada par `server.ts`
+ `client.ts` executa ponta a ponta, e o cliente sai com código diferente de zero em qualquer
divergência:

| História | O que demonstra | Como executar |
| --- | --- | --- |
| [`quickstart-stdio/`](examples/quickstart-stdio/) | Servidor stdio mínimo; descoberta + chamadas de ferramentas (incl. padrões SDL) | `npm run example` |
| [`express-http/`](examples/express-http/) | Servidor MCP Streamable HTTP sem estado no Express | terminal 1: `npm run example:http:server`<br>terminal 2: `npm run example:http:client` |

Eles compilam via `tsconfig.examples.json` (saída em `dist-examples/`) e importam a biblioteca
diretamente de `src/`, portanto não é necessário nenhum passo de empacotamento.

## Stack

- **Runtime**: Node.js, módulos CommonJS (`"type": "commonjs"` no `package.json`). Não há campo
  `engines`; as dependências atuais exigem Node `^22 || ^24 || >=26`.
- **Linguagem**: TypeScript, compilado para `dist/` (veja [Primeiros passos](#primeiros-passos)).
- **Dependências** (`graphql-schema-to-mcp` em si): `graphql`, `@modelcontextprotocol/server`,
  `@modelcontextprotocol/client`, `zod`.
- **Dependências de desenvolvimento**: Jest + ts-jest + TypeScript; `express` e
  `@modelcontextprotocol/node` (wrapper do transporte Node) são usados apenas pelo exemplo HTTP.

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
