/**
 * Registration of type-derived MCP resources — T017 (US2).
 * Source of truth: contracts/schema-mapping.md §6–§7, data-model.md TypeDescriptor/
 * MappingRegistry, research.md D7 and quickstart V4.
 *
 * Deterministic decisions documented here (Princípio I da constituição — rastreabilidade):
 * - Catalog scope: OBJECT/ENUM/UNION/INTERFACE types get a static resource at
 *   `graphql://types/<kebab(type)>` (§6 + §7 entries). Operation roots (Query/Mutation) are
 *   excluded: their fields are already published as tools (§5) and a "type" resource over the
 *   root would have no read semantics. Scalars/input objects are outside the catalog scope
 *   (see descriptors.ts header).
 * - §6 template heuristic (all conditions required): object type with a field named exactly
 *   `id` of type `ID!` AND a Query field returning that exact object (NonNull-unwrapped,
 *   lists rejected) accepting a unique argument of type `ID!`. Several candidates resolve to
 *   the alphabetically first field name — same determinism rule as the tool ordering (§2).
 * - Pluralization: template names/URIs use `${kebab(typeName)}s` ("plural-ish", D7); collisions
 *   in each name space (statics and template plurals are resolved independently — the SDK keys
 *   statics by URI and templates by name) resolve with the documented ordinal suffix (§2 regra 2).
 * - Enumeration (§6): a zero-arg Query field whose return unwraps to `[Type!]`/`[Type!]!` of a
 *   heuristic-passing type is the enumerable equivalent; its `list` callback executes it and
 *   emits one URI per item. Items carry `name: String(id)` because the id field is the only
 *   property the heuristic guarantees (the listing protocol requires a name per resource).
 * - Failure policy (§6 + error contract): read failures produce the structured EXECUTION_ERROR
 *   envelope with safe fixed messages — GraphQL internals are never forwarded to the client.
 */

import {
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLSchema,
  graphql
} from 'graphql' // valores: instanceof na detecção de kinds/wrappers; graphql() para execução
import type { GraphQLField, GraphQLNamedType, GraphQLOutputType } from 'graphql'
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/server' // valores: new ResourceTemplate
import type { ReadResourceCallback, ReadResourceTemplateCallback } from '@modelcontextprotocol/server'
import { createStructuredError, formatStructuredError } from '../errors'
import { describeType, type CatalogEntry } from '../mapping/descriptors'
import { buildSelectionSet } from '../mapping/selection-set'
import { compareAlphabetically, resolveUniqueNames, sortedTypeNames, toKebabCase } from '../mapping/naming'
import type { MappingRegistry } from './registry'

export interface RegisterResourcesOptions {
  schema: GraphQLSchema
  mcpServer: McpServer
  registry: MappingRegistry
  /**
   * Contexto GraphQL repassado às execuções de leitura/enumeração (feature 005, research D1 /
   * data-model.md § 4). Opcional e aditivo: ausente ⇒ `undefined` = comportamento pré-feature (G-C3).
   */
  contextValue?: unknown
}

/** Safe fixed messages for read failures (§6) — never carry GraphQL/JS internals. */
const NOT_FOUND_MESSAGE = 'resource not found'
const READ_FAILURE_MESSAGE = 'could not read resource'

/** JSON payload conventions for every published resource. */
const RESOURCE_MIME_TYPE = 'application/json'

/** Query field candidate in deterministic (alphabetical) visitation order. */
interface QueryFieldCandidate {
  fieldName: string
  field: GraphQLField<unknown, unknown>
}

/** Static catalog entry, built eagerly so reads never recompute (deterministic + cheap). */
interface StaticResourceDef {
  baseName: string
  description: string
  overview: CatalogEntry
}

/** Template entry for a type that passes the §6 heuristic. */
interface TemplateResourceDef {
  basePlural: string
  description: string
  readField: QueryFieldCandidate
  listField: QueryFieldCandidate | undefined
}

/** Unwraps NonNull wrappers only — lists are NOT unwrapped here (§6 "retorna esse tipo"). */
function unwrapNonNullOnly (type: GraphQLOutputType): GraphQLOutputType {
  let current = type
  while (current instanceof GraphQLNonNull) {
    // graphql-js brands NonNull with a private field, which defeats TS narrowing across the
    // output-type union; structural cast through unknown keeps the unwrap total at runtime.
    current = (current as unknown as { ofType: GraphQLOutputType }).ofType
  }
  return current
}

/** Deterministic GraphQL operation name for generated documents (same rule as tools.ts). */
function operationName (fieldName: string): string {
  return `${fieldName.charAt(0).toUpperCase()}${fieldName.slice(1)}`
}

/** All Query fields in alphabetical order — the only source of §6 candidates. */
function queryFieldCandidates (schema: GraphQLSchema): QueryFieldCandidate[] {
  const queryType = schema.getQueryType()
  if (queryType == null) {
    return [] // schemas without a query root are constructible; degrade gracefully
  }
  return Object.keys(queryType.getFields())
    .sort(compareAlphabetically)
    .map((fieldName) => ({ fieldName, field: queryType.getFields()[fieldName] }))
}

/** §6 heuristic part 1: a field named exactly `id` with SDL type `ID!`. */
function hasStrictIdField (type: GraphQLObjectType): boolean {
  const idField = type.getFields().id
  return Boolean(idField) && (idField as GraphQLField<unknown, unknown>).type.toString() === 'ID!'
}

/** §6 heuristic part 2 (read): unique `ID!` argument + returns exactly this object type. */
function findIdQueryCandidate (
  candidates: readonly QueryFieldCandidate[],
  objectType: GraphQLObjectType
): QueryFieldCandidate | undefined {
  for (const candidate of candidates) {
    const named = unwrapNonNullOnly(candidate.field.type)
    if (!(named instanceof GraphQLObjectType) || named.name !== objectType.name) {
      continue
    }
    if (candidate.field.args.length !== 1) {
      continue
    }
    const arg = candidate.field.args[0]
    if (arg.type.toString() !== 'ID!') {
      continue
    }
    return candidate // alphabetical-first among valid candidates (§2 regra 2)
  }
  return undefined
}

/** §6 enumeration equivalent: zero-arg query returning a non-null-element list of the type. */
function findCollectionQueryCandidate (
  candidates: readonly QueryFieldCandidate[],
  objectType: GraphQLObjectType
): QueryFieldCandidate | undefined {
  for (const candidate of candidates) {
    if (candidate.field.args.length !== 0) {
      continue
    }
    const unwrapped = unwrapNonNullOnly(candidate.field.type)
    if (!(unwrapped instanceof GraphQLList)) {
      continue
    }
    const listElement = unwrapped.ofType
    if (!(listElement instanceof GraphQLNonNull)) {
      continue // [Type] (nullable elements) rejected
    }
    const named = unwrapNonNullOnly(listElement)
    if (!(named instanceof GraphQLObjectType) || named.name !== objectType.name) {
      continue
    }
    return candidate
  }
  return undefined
}

/** Error envelope content — the single visible output for failed reads (§ error contract). */
function errorResult (uri: URL, message: string): { contents: Array<{ uri: string, mimeType: string, text: string }> } {
  const structured = createStructuredError('EXECUTION_ERROR', message)
  return {
    contents: [{ uri: uri.toString(), mimeType: RESOURCE_MIME_TYPE, text: formatStructuredError(structured) }]
  }
}

/** Success envelope content for a read callback. */
function successResult (uri: URL, payload: unknown): { contents: Array<{ uri: string, mimeType: string, text: string }> } {
  return { contents: [{ uri: uri.toString(), mimeType: RESOURCE_MIME_TYPE, text: JSON.stringify(payload) }] }
}

/**
 * `list` callback for templates with an enumerable equivalent (§6). Failures degrade to an
 * empty listing — enumeration must never leak GraphQL internals nor break resources/list.
 * `contextValue` (feature 005, D1): mesmo contexto da troca entregue ao executor; ausente ⇒ undefined.
 */
function makeCollectionListCallback (
  schema: GraphQLSchema,
  candidate: QueryFieldCandidate,
  plural: string,
  contextValue?: unknown
): () => Promise<{ resources: Array<{ uri: string, name: string }> }> {
  return async () => {
    const source = `query ${operationName(candidate.fieldName)} { ${candidate.fieldName} { id } }`
    const result = await graphql({ schema, source, contextValue })
    if (result.errors != null) {
      return { resources: [] }
    }
    const items = (result.data as Record<string, unknown>)[candidate.fieldName] as unknown[]
    // Only `id` is selected because it is the single property the heuristic guarantees;
    // String(id) keeps the emitted URI/name stable for scalar-ish ids.
    return {
      resources: items.map((item) => {
        const id = String((item as Record<string, unknown>).id)
        return { uri: `graphql://${plural}/${id}`, name: id }
      })
    }
  }
}

/**
 * Registers static resources per catalogable type and §6 templates for id-identifiable
 * object types. Deterministic order: alphabetical typeMap walk (sortedTypeNames), then the
 * two independent name spaces (statics, template plurals) resolved with ordinal suffixes.
 * The received schema is not mutated (data-model Regra 2).
 */
export function registerResources (options: RegisterResourcesOptions): void {
  const { schema, mcpServer, registry, contextValue } = options

  const candidates = queryFieldCandidates(schema)
  const staticDefs: StaticResourceDef[] = []
  const templateDefs: TemplateResourceDef[] = []

  for (const typeName of sortedTypeNames(schema.getTypeMap())) {
    const type = schema.getType(typeName) as GraphQLNamedType
    if (type === schema.getQueryType() || type === schema.getMutationType()) {
      continue // roots → tools (§5)
    }

    const overview = describeType(type, schema)
    if (overview === undefined) {
      continue // scalars/input objects: outside catalog scope
    }

    const description = type.description ?? `Type: ${typeName}`
    staticDefs.push({ baseName: toKebabCase(typeName), description, overview })

    if (!(type instanceof GraphQLObjectType) || !hasStrictIdField(type)) {
      continue
    }
    const readField = findIdQueryCandidate(candidates, type)
    if (readField == null) {
      continue // §6 heuristic not met → static resource only (FR-006 "quando fizer sentido")
    }
    templateDefs.push({
      basePlural: `${toKebabCase(typeName)}s`,
      description,
      readField,
      listField: findCollectionQueryCandidate(candidates, type)
    })
  }

  // Two independent deterministic name spaces (SDK keys statics by URI, templates by name).
  const staticNames = resolveUniqueNames(staticDefs.map((def) => def.baseName))
  const pluralNames = resolveUniqueNames(templateDefs.map((def) => def.basePlural))

  staticDefs.forEach((def, index) => {
    const name = staticNames[index]
    const staticUri = `graphql://types/${name}`
    const readCallback: ReadResourceCallback = async (uri) => successResult(uri, def.overview)

    registry.entries.push({ kind: 'resource', name, uri: staticUri, description: def.description })
    mcpServer.registerResource(name, staticUri, { description: def.description, mimeType: RESOURCE_MIME_TYPE }, readCallback)
  })

  templateDefs.forEach((def, index) => {
    const plural = pluralNames[index]
    const uriTemplate = `graphql://${plural}/{id}`
    // `{ list: undefined }` explicitly (constructor contract + §6 wording): no enumeration
    // unless a documented equivalent query exists.
    const template = new ResourceTemplate(uriTemplate, {
      list: (def.listField != null) ? makeCollectionListCallback(schema, def.listField, plural, contextValue) : undefined
    })

    const readCallback: ReadResourceTemplateCallback = async (uri, variables) => {
      const arg = def.readField.field.args[0]
      const variableName = arg.name
      try {
        const selection = buildSelectionSet(def.readField.field.type, schema, new Set<string>())
        const source =
          `query ${operationName(def.readField.fieldName)}($${variableName}: ${arg.type.toString()})` +
          ` { ${def.readField.fieldName}(${variableName}: $${variableName})${selection} }`
        // Feature 005 (research D1): o MESMO contexto da troca entregue ao executor — a leitura
        // template observa o valor computado para a requisição (FR-003/G-C6); ausente ⇒ undefined.
        const result = await graphql({ schema, source, variableValues: { [variableName]: variables.id }, contextValue })

        const data = result.data as Record<string, unknown> | null
        if ((result.errors != null) || data === null || data[def.readField.fieldName] == null) {
          return errorResult(uri, NOT_FOUND_MESSAGE)
        }
        return successResult(uri, data[def.readField.fieldName])
      } catch {
        // Defensive: graphql() fulfills with data-or-errors per its public contract, so this
        // arm guards only catastrophes outside the library's control. A targeted spec forces a
        // rejection through a spy and pins that the fallback emits the safe envelope — never a
        // raw JS error (stack/paths/credentials) reaching the client.
        return errorResult(uri, READ_FAILURE_MESSAGE)
      }
    }

    registry.entries.push({ kind: 'resource', name: plural, uri: uriTemplate, description: def.description })
    mcpServer.registerResource(plural, template, { description: def.description, mimeType: RESOURCE_MIME_TYPE }, readCallback)
  })
}
