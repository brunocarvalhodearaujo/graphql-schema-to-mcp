/**
 * Unit tests for type-descriptor generation (T016 — US2).
 * Source of truth: contracts/schema-mapping.md §6–§7 + data-model.md TypeDescriptor.
 * Determinism and metadata preservation are contractual: same input → same JSON, SDL
 * descriptions preserved, structural collections in a documented stable order.
 */

import { buildSchema, type GraphQLNamedType, type GraphQLSchema } from 'graphql'
import { describeType } from './descriptors'

/** Resolves a schema type by name or fails the test loudly (replaces non-null assertions). */
function getCatalogType (schema: GraphQLSchema, name: string): GraphQLNamedType {
  const type = schema.getType(name)
  if (type === undefined) {
    throw new Error(`tipo ${name} ausente do schema`)
  }
  return type
}

describe('describeType — structural overview per GraphQL type (§6)', () => {
  test('object type → kind OBJECT with all fields sorted alphabetically and descriptions preserved', () => {
    const schema = buildSchema(`
      """A task entity."""
      type Todo { id: ID! title: String! done: Boolean }
    `)

    expect(describeType(getCatalogType(schema, 'Todo'), schema)).toEqual({
      name: 'Todo',
      kind: 'OBJECT',
      description: 'A task entity.',
      fields: [
        { name: 'done', type: 'Boolean' },
        { name: 'id', type: 'ID!' },
        { name: 'title', type: 'String!' }
      ]
    })
  })

  test('object type without SDL description → no description key in the overview', () => {
    const schema = buildSchema('type Point { x: Int y: Int }')

    const overview = describeType(getCatalogType(schema, 'Point'), schema)
    expect(overview).toMatchObject({ name: 'Point', kind: 'OBJECT' })
    expect('description' in (overview ?? {})).toBe(false)
  })

  test('enum → concrete values in declaration order with per-value descriptions preserved (§7)', () => {
    const schema = buildSchema(`
      """Task lifecycle."""
      enum Status {
        """Not started yet."""
        TODO
        IN_PROGRESS
        DONE
      }
    `)

    expect(describeType(getCatalogType(schema, 'Status'), schema)).toEqual({
      name: 'Status',
      kind: 'ENUM',
      description: 'Task lifecycle.',
      values: [
        { name: 'TODO', description: 'Not started yet.' },
        { name: 'IN_PROGRESS' },
        { name: 'DONE' }
      ]
    })
  })

  test('enum without type-level or value-level descriptions → kind ENUM with bare values', () => {
    const schema = buildSchema('enum Color { RED GREEN }')

    expect(describeType(getCatalogType(schema, 'Color'), schema)).toEqual({
      name: 'Color',
      kind: 'ENUM',
      values: [{ name: 'RED' }, { name: 'GREEN' }]
    })
  })

  test('union → possible member type names resolved via getPossibleTypes, sorted alphabetically (§7)', () => {
    const schema = buildSchema(`
      """A searchable result."""
      union SearchResult = Todo | Book | Author
      type Todo { id: ID! }
      type Book { id: ID! }
      type Author { name: String }
    `)

    expect(describeType(getCatalogType(schema, 'SearchResult'), schema)).toEqual({
      name: 'SearchResult',
      kind: 'UNION',
      description: 'A searchable result.',
      members: ['Author', 'Book', 'Todo']
    })
  })

  test('interface → implementations resolved via getImplementations, sorted alphabetically (§7)', () => {
    const schema = buildSchema(`
      interface Node { id: ID! }
      type Book implements Node { id: ID! }
      type Todo implements Node { id: ID! }
    `)

    expect(describeType(getCatalogType(schema, 'Node'), schema)).toEqual({
      name: 'Node',
      kind: 'INTERFACE',
      implementations: ['Book', 'Todo']
    })
  })

  test('interface without implementations (valid SDL edge case) → empty implementations array', () => {
    const schema = buildSchema('interface Marker { label: String }')

    expect(describeType(getCatalogType(schema, 'Marker'), schema)).toMatchObject({ name: 'Marker', kind: 'INTERFACE', implementations: [] })
  })

  test('scalar and input object types are not part of the catalog → undefined (documented exclusion)', () => {
    const schema = buildSchema(`
      scalar UrlString
      input TodoFilter { done: Boolean }
      type Query { ping: String }
    `)

    expect(describeType(getCatalogType(schema, 'UrlString'), schema)).toBeUndefined()
    expect(describeType(getCatalogType(schema, 'TodoFilter'), schema)).toBeUndefined()
  })
})
