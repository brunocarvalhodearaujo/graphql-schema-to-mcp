/**
 * Schema de demonstração compartilhado entre as histórias de examples/.
 *
 * Mesma lógica do diretório `shared/` do repositório de referência do SDK MCP:
 * scaffolding importado por todas as histórias, sem ser uma história em si.
 * O schema é derivado de SDL (Princípio I da constituição — fonte de verdade) e os
 * resolvers são in-memory: aqui eles representam o "lado da aplicação" que um
 * consumidor real traria (DB, serviços etc.); a biblioteca `schemaToMcp` só faz o bridge.
 *
 * Os resolvers seguem o estilo moderno do tutorial W3Schools de GraphQL em Node.js
 * (objeto único com arrow functions e destructuring nos argumentos). Uma diferença
 * necessária: como a biblioteca executa `graphql({ schema, source, variableValues })`
 * sem rootValue (ver D5 do research da spec 001), não dá para apenas passar o objeto —
 * cada resolver é anexado ao campo correspondente em `attachResolvers()`.
 */

import { buildSchema } from 'graphql';
import type { GraphQLObjectType, GraphQLSchema } from 'graphql';

/** Argumentos recebidos pelos resolvers (o executor sempre passa um objeto de args). */
type ResolverArgs = Record<string, unknown>;

/** Assinatura dos resolvers do schema de demonstração. */
type FieldResolver = (args: ResolverArgs) => TodoRecord | string | null;

/**
 * SDL do schema de demonstração: um mini CRUD de tarefas.
 * As descrições usam blocos `"""..."""` (não comentários `#`): só elas viram a
 * descrição dos fields/tools preservada pelo bridge (FR-003).
 */
export const DEMO_SDL = `
"""A tarefa tem identificador, título e estado de conclusão."""
type Todo {
  id: ID!
  title: String!
  completed: Boolean!
}

"""O tipo Query é a raiz de todas as consultas GraphQL."""
type Query {
  """Retorna uma saudação personalizada para o nome informado."""
  greet(name: String!): String!

  """Busca um todo pelo identificador; null quando não existe."""
  todo(id: ID!): Todo
}

"""O tipo Mutation é a raiz de todas as modificações."""
type Mutation {
  """Cria um novo todo e retorna o registro criado."""
  createTodo(title: String!, completed: Boolean = false): Todo
}
`;

// ---------------------------------------------------------------------------
// Dados de exemplo (in-memory) — o "banco" simples que os resolvers consultam.
// ---------------------------------------------------------------------------

/** Registro de uma tarefa no "banco" in-memory da demonstração. */
export interface TodoRecord {
  id: string;
  title: string;
  completed: boolean;
}

const todos: TodoRecord[] = [];
let nextId = 0;

// ---------------------------------------------------------------------------
// Resolvers — estilo W3Schools: um objeto só, arrow functions, destructuring.
// ---------------------------------------------------------------------------

const resolvers: Record<string, FieldResolver> = {
  greet: ({ name }) => `Olá, ${String(name)}!`,
  todo: ({ id }) => todos.find((todo) => todo.id === String(id)) ?? null,
  // O default de `completed` já é aplicado pelo GraphQL (default da SDL); a coerção
  // explícita abaixo é apenas segurança de tipos, já que args chega como Record<string, unknown>.
  createTodo: ({ title, completed }) => {
    const todo: TodoRecord = { id: String(++nextId), title: String(title), completed: Boolean(completed ?? false) };
    todos.push(todo);
    return todo;
  },
};

/**
 * Anexa cada resolver ao campo de mesmo nome no Query/Mutation do schema.
 * O graphql-js v17 permite sobrescrever `resolve` programaticamente nos campos
 * construídos via SDL — é o equivalente funcional ao rootValue dos tutoriais.
 */
function attachResolvers(schema: GraphQLSchema): void {
  const roots = [schema.getQueryType(), schema.getMutationType()].filter(
    (type): type is GraphQLObjectType => Boolean(type)
  );

  for (const [fieldName, resolver] of Object.entries(resolvers)) {
    const root = roots.find((type) => type.getFields()[fieldName]);
    if (!root) throw new Error(`Resolver sem campo correspondente no schema: ${fieldName}`);
    // O cast é seguro: o executor do graphql-js sempre entrega os argumentos como objeto.
    root.getFields()[fieldName].resolve = (_source, args) => resolver((args ?? {}) as ResolverArgs);
  }
}

/**
 * Constrói o schema de demonstração (SDL + resolvers in-memory acoplados aos campos).
 * A biblioteca não injeta executores (ver D5 do research da spec 001); em uma aplicação
 * real os resolvers viriam de code-first, dataloader ou camada de acesso a dados.
 */
export function buildDemoSchema(): GraphQLSchema {
  const schema = buildSchema(DEMO_SDL);

  const query = schema.getQueryType();
  const mutation = schema.getMutationType();
  if (!query || !mutation) {
    throw new Error('schema de demonstração sem Query/Mutation');
  }

  attachResolvers(schema);
  return schema;
}

/** Reinicia o estado in-memory — usado para isolar execuções de demonstração. */
export function resetDemoState(): void {
  todos.length = 0;
  nextId = 0;
}