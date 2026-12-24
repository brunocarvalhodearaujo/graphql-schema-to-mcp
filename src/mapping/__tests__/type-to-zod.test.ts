/**
 * Testes do mapeamento GraphQL → zod (T006).
 * Fonte de verdade: contracts/schema-mapping.md §3–§4 + data-model.md §3 (ArgumentBinding).
 * Cobrem escalares, nulabilidade/listas aninhadas, enums, defaults, obrigatoriedade
 * e union/interface em argumento (z.unknown() sem inventar validação estrutural).
 */

import {
  buildSchema,
  GraphQLEnumType,
  GraphQLBoolean,
  GraphQLInt,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLString,
} from 'graphql';
import type { GraphQLArgument } from 'graphql';
import { argumentToBinding } from '../type-to-zod';
import type { ArgumentBinding } from '../type-to-zod';

/** Extrai um argumento de campo por nome (helper determinístico). */
function argOf(schema: GraphQLSchema, fieldName: string, argName: string): GraphQLArgument {
  const field = schema.getQueryType()?.getFields()[fieldName];
  if (!field) throw new Error(`campo ${fieldName} não encontrado no schema`);
  const arg = field.args.find((a) => a.name === argName);
  if (!arg) throw new Error(`argumento ${argName} não encontrado`);
  return arg;
}

describe('Escalars (§3 do contrato de mapeamento)', () => {
  test('String → z.string(): aceita texto, rejeita número', () => {
    const schema = buildSchema(`type Query { echo(text: String!): String }`);
    const b = argumentToBinding(argOf(schema, 'echo', 'text'), schema);
    expect(b.zodField.safeParse('abc').success).toBe(true);
    expect(b.zodField.safeParse(123).success).toBe(false);
    expect(b.isRequired).toBe(true);
  });

  test('Int → z.number().int(): aceita inteiro, rejeita float e string', () => {
    const schema = buildSchema(`type Query { count(num: Int!): String }`);
    const b = argumentToBinding(argOf(schema, 'count', 'num'), schema);
    expect(b.zodField.safeParse(5).success).toBe(true);
    expect(b.zodField.safeParse(2.5).success).toBe(false);
    expect(b.zodField.safeParse('5').success).toBe(false);
  });

  test('Float → z.number(): aceita valor decimal', () => {
    const schema = buildSchema(`type Query { ratio(r: Float!): String }`);
    const b = argumentToBinding(argOf(schema, 'ratio', 'r'), schema);
    expect(b.zodField.safeParse(2.5).success).toBe(true);
    expect(b.zodField.safeParse('x').success).toBe(false);
  });

  test('Boolean → z.boolean(): aceita literal booleano apenas', () => {
    const schema = buildSchema(`type Query { flag(f: Boolean!): String }`);
    const b = argumentToBinding(argOf(schema, 'flag', 'f'), schema);
    expect(b.zodField.safeParse(true).success).toBe(true);
    expect(b.zodField.safeParse('true').success).toBe(false);
  });

  test('ID → z.string(): referência é string (decisão própria documentada no contrato)', () => {
    const schema = buildSchema(`type Query { item(id: ID!): String }`);
    const b = argumentToBinding(argOf(schema, 'item', 'id'), schema);
    expect(b.zodField.safeParse('42').success).toBe(true);
    expect(b.zodField.safeParse(42).success).toBe(false);
  });

  test('scalar customizado sem mapeamento → z.unknown(): aceita qualquer valor (ramo default)', () => {
    const schema = buildSchema(`scalar Date type Query { event(at: Date!): String }`);
    const b = argumentToBinding(argOf(schema, 'event', 'at'), schema);
    expect(b.zodField.safeParse('2026-01-01').success).toBe(true);
    expect(b.zodField.safeParse(42).success).toBe(true); // conservador: nada é rejeitado
  });
});

describe('Nulabilidade e estruturas (§4)', () => {
  test('argumento opcional (nullable) aceita ausência e null; obrigatório exige presença', () => {
    const schema = buildSchema(`type Query { maybe(name: String): String must(id: ID!): String }`);
    const optional = argumentToBinding(argOf(schema, 'maybe', 'name'), schema);
    const required = argumentToBinding(argOf(schema, 'must', 'id'), schema);

    expect(optional.isRequired).toBe(false);
    expect(required.isRequired).toBe(true);

    // Ausência (undefined): opcional passa; obrigatório falha.
    expect(optional.zodField.safeParse(undefined).success).toBe(true);
    expect(required.zodField.safeParse(undefined).success).toBe(false);
    // Null explícito: só o nullable aceita.
    expect(optional.zodField.safeParse(null).success).toBe(true);
    expect(required.zodField.safeParse(null).success).toBe(false);
  });

  test('[String!]! → array obrigatório com elementos não-nulos', () => {
    const schema = buildSchema(`type Query { list(names: [String!]!): String }`);
    const b = argumentToBinding(argOf(schema, 'list', 'names'), schema);
    expect(b.isRequired).toBe(true);
    expect(b.zodField.safeParse(['a', 'b']).success).toBe(true);
    expect(b.zodField.safeParse(['a', null]).success).toBe(false);
    expect(b.zodField.safeParse('a').success).toBe(false);
  });

  test('[String] (lista de elementos nullable, lista opcional) — regra nullableArrayItems do contrato', () => {
    const schema = buildSchema(`type Query { maybeList(names: [String]): String }`);
    const b = argumentToBinding(argOf(schema, 'maybeList', 'names'), schema);
    expect(b.isRequired).toBe(false);
    expect(b.zodField.safeParse(['a', null]).success).toBe(true);
    expect(b.zodField.safeParse(null).success).toBe(true); // lista opcional pode ser nula
    expect(b.zodField.safeParse([1]).success).toBe(false);
  });

  test('lista aninhada [[String!]] mapeia recursivamente', () => {
    const schema = buildSchema(`type Query { mats(m: [[String!]]): String }`);
    const b = argumentToBinding(argOf(schema, 'mats', 'm'), schema);
    expect(b.zodField.safeParse([['a', 'b']]).success).toBe(true);
    expect(b.zodField.safeParse([['a', null]]).success).toBe(false);
  });

  test('enum → z.enum com valores na ordem da SDL; rejeita valor fora do enum', () => {
    const schema = buildSchema(`enum Color { RED GREEN } type Query { paint(c: Color!): String }`);
    const b = argumentToBinding(argOf(schema, 'paint', 'c'), schema);
    expect(b.zodField.safeParse('RED').success).toBe(true);
    expect(b.zodField.safeParse('GREEN').success).toBe(true);
    expect(b.zodField.safeParse('BLUE').success).toBe(false);
  });

  test('input object opcional com field interno obrigatório e default: parse direto', () => {
    const schema = buildSchema(
      `enum Color { RED GREEN } input Filters { color: Color = RED size: Int! } type Query { apply(filter: Filters): String }`
    );
    const b = argumentToBinding(argOf(schema, 'apply', 'filter'), schema);
    expect(b.isRequired).toBe(false);

    // Ausência total do argumento opcional passa.
    expect(b.zodField.safeParse(undefined).success).toBe(true);
    // Objeto vazio falha: field interno `size` é obrigatório sem default.
    const empty = b.zodField.safeParse({});
    expect(empty.success).toBe(false);
    // Com `size`, o default interno de `color` aplica-se.
    const withSize = b.zodField.safeParse({ size: 1 });
    expect(withSize.success).toBe(true);
    if (withSize.success) {
      expect((withSize.data as Record<string, unknown>).color).toBe('RED');
    }
  });
});

describe('Defaults e obrigatoriedade na SDL (FR-003/FR-004)', () => {
  test('argumento com default: defaultValue é o valor JS convertido e .default() aplica quando ausente', () => {
    const schema = buildSchema(`type Query { toggle(isCompleted: Boolean = false): String }`);
    const b = argumentToBinding(argOf(schema, 'toggle', 'isCompleted'), schema);
    expect(b.defaultValue).toBe(false);
    expect(b.isRequired).toBe(false);
    // zod v4 aplica .default(...) para input undefined — inspecionável no parse.
    const parsed = b.zodField.safeParse(undefined);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toBe(false);
  });

  test('enum com default: defaultValue é o literal da SDL', () => {
    const schema = buildSchema(`enum Color { RED GREEN } type Query { paint(c: Color = GREEN): String }`);
    const b = argumentToBinding(argOf(schema, 'paint', 'c'), schema);
    expect(b.defaultValue).toBe('GREEN');
  });

  test('argumento obrigatório sem default → defaultValue é undefined', () => {
    const schema = buildSchema(`type Query { must(id: ID!): String }`);
    const b = argumentToBinding(argOf(schema, 'must', 'id'), schema);
    expect(b.defaultValue).toBeUndefined();
  });
});

describe('Union/interface em argumento (§4 — nunca inventar validação estrutural)', () => {
  test('union como argumento → z.unknown(): aceita qualquer valor', () => {
    const schema = buildSchema(
      `type Todo { id: ID! } type Note { id: ID! } union Thing = Todo | Note type Query { search(q: Thing!): String }`
    );
    const b = argumentToBinding(argOf(schema, 'search', 'q'), schema);
    expect(b.zodField.safeParse({ anything: true }).success).toBe(true);
    expect(b.zodField.safeParse('texto').success).toBe(true);
    expect(b.zodField.safeParse(42).success).toBe(true); // z.unknown() aceita qualquer valor
  });

  test('interface como argumento → idem (unknown), sem estrutura inventada', () => {
    const schema = buildSchema(
      `interface Node { id: ID! } type User implements Node { id: ID! } type Query { node(n: Node!): String }`
    );
    const b = argumentToBinding(argOf(schema, 'node', 'n'), schema);
    expect(b.zodField.safeParse({ x: [1, 2] }).success).toBe(true);
  });

  test('description do binding lista os tipos concretos possíveis (exemplo do contrato)', () => {
    const schema = buildSchema(
      `type Todo { id: ID! } type Note { id: ID! } union Thing = Todo | Note type Query { search(q: Thing!): String }`
    );
    const b = argumentToBinding(argOf(schema, 'search', 'q'), schema);
    expect(b.description).toBeDefined();
    expect(b.description).toContain('Todo');
    expect(b.description).toContain('Note');
  });
});

describe('ArgumentBinding — metadados preservados (data-model §3)', () => {
  test('graphQLName é o nome GraphQL do argumento; description da SDL é preservada', () => {
    const schema = buildSchema(
      `type Query { "Operação de exemplo" item("Identificador do todo" id: ID!): String }`
    );
    const b = argumentToBinding(argOf(schema, 'item', 'id'), schema);
    expect(b.graphQLName).toBe('id');
    expect(b.description).toBe('Identificador do todo');
    expect(b.isRequired).toBe(true);
  });

  test('description ausente → undefined (não inventa descrição)', () => {
    const schema = buildSchema(`type Query { go(target: String): String }`);
    const b = argumentToBinding(argOf(schema, 'go', 'target'), schema);
    expect(b.description).toBeUndefined();
  });
});

describe('Casos de borda — esquemas programáticos e guardas defensivos', () => {
  test('default programático tipado (GraphQLDefaultInput { value }) é detectado e aplica-se no parse ausente', () => {
    // Esquemas construídos via API não têm AST: o default vive em value.default na forma
    // GraphQLDefaultInput = { value } (contrato de tipos do graphql-js v17).
    const Query = new GraphQLObjectType({
      name: 'Query',
      fields: { greet: { type: GraphQLString, args: { times: { type: GraphQLInt, default: { value: 3 } } } } },
    });
    const schema = new GraphQLSchema({ query: Query });

    const b = argumentToBinding(argOf(schema, 'greet', 'times'), schema);
    expect(b.defaultValue).toBe(3);
    expect(b.isRequired).toBe(false);
    const parsed = b.zodField.safeParse(undefined);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toBe(3);
  });

  test('default programático falso/zero ({ value: 0 } / { value: false }) é preservado', () => {
    // Truthiness sobre o wrapper descartaria 0/false: defaults legítimos que a SDL também aceita.
    const Query = new GraphQLObjectType({
      name: 'Query',
      fields: {
        t: {
          type: GraphQLString,
          args: {
            count: { type: GraphQLInt, default: { value: 0 } },
            flag: { type: GraphQLBoolean, default: { value: false } },
          },
        },
      },
    });
    const schema = new GraphQLSchema({ query: Query });

    const count = argumentToBinding(argOf(schema, 't', 'count'), schema);
    expect(count.defaultValue).toBe(0);
    expect(count.zodField.safeParse(undefined)).toMatchObject({ success: true, data: 0 });

    const flag = argumentToBinding(argOf(schema, 't', 'flag'), schema);
    expect(flag.defaultValue).toBe(false);
    expect(flag.zodField.safeParse(undefined)).toMatchObject({ success: true, data: false });
  });

  test('enum programático vazio → z.never(): rejeita qualquer valor com clareza', () => {
    // A SDL proíbe enums vazios; via API é construível. O mapeamento degrada para z.never().
    const Status = new GraphQLEnumType({ name: 'Status', values: {} });
    const Query = new GraphQLObjectType({
      name: 'Query',
      fields: { set: { type: GraphQLString, args: { s: { type: Status } } } },
    });
    const schema = new GraphQLSchema({ query: Query });

    const b = argumentToBinding(argOf(schema, 'set', 's'), schema);
    expect(b.zodField.safeParse('ANY').success).toBe(false); // z.never() rejeita tudo
    expect(b.zodField.safeParse(undefined).success).toBe(true); // argumento nullable aceita ausência
  });

  test('input object obrigatório (Filters!) não recebe .nullable(): null e ausência são rejeitados', () => {
    const schema = buildSchema(
      `enum Color { RED } input Filters { color: Color = RED } type Query { apply(f: Filters!): String }`
    );
    const b = argumentToBinding(argOf(schema, 'apply', 'f'), schema);
    expect(b.isRequired).toBe(true);

    expect(b.zodField.safeParse(null).success).toBe(false); // NonNull: sem .nullable()
    expect(b.zodField.safeParse(undefined).success).toBe(false);

    // Objeto vazio passa porque `color` tem default interno.
    const empty = b.zodField.safeParse({});
    expect(empty.success).toBe(true);
    if (empty.success) expect((empty.data as Record<string, unknown>).color).toBe('RED');
  });
});
