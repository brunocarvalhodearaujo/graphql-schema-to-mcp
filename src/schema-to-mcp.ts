/**
 * Orquestrador da conversão schema GraphQL → artefatos MCP (T012 — US1).
 * Fonte de verdade: contracts/public-api.md (assinatura, pré-condições e garantias) e
 * contracts/schema-mapping.md §2 (nomes determinísticos) / §5 (tools de operação).
 *
 * Determinismo (§2 regra 2): o typeMap é percorrido em ordem alfabética EXPLÍCITA
 * (sortedTypeNames — nunca a ordem de Object.keys) e os campos de cada tipo também são
 * ordenados; a mesma entrada produz sempre os mesmos nomes/registros (Regra 1 do data-model).
 * O schema recebido não é mutado (data-model Regra 2 / public-api garantia 5).
 */

import { GraphQLObjectType, GraphQLSchema } from 'graphql' // valores: instanceof na validação de entradas
import { McpServer } from '@modelcontextprotocol/server' // valor: instanceof
import { createStructuredError, formatStructuredError } from './errors'
import { resolveUniqueNames, sortedTypeNames } from './mapping/naming'
import { createMappingRegistry, type MappingRegistry } from './registration/registry'
import { registerResources } from './registration/resources'
import { registerOperationTools, type OperationToolTarget } from './registration/tools'

export interface SchemaToMcpOptions {
  /** Schema GraphQL a converter (fonte de verdade única). */
  schema: GraphQLSchema
  /** Servidor MCP que receberá os registros. */
  mcpServer: McpServer
  /**
   * Contexto GraphQL entregue ao executor como `contextValue` (3º argumento de todo field
   * resolver) — feature 005, research D1 / data-model.md § 4. Campo opcional e aditivo: a sua
   * omissão (`undefined`) preserva byte-a-byte o comportamento pré-feature (G-C3). O valor é
   * tratado como sensível: nunca é logado nem incorporado a mensagens visíveis ao cliente.
   */
  contextValue?: unknown
}

/** Erro de desenvolvedor no servidor (uso programático incorreto): mensagem segura no formato canônico do envelope. Lançamento síncrono é aceitável neste caso — documentar no README (public-api.md "Pré-condições de entrada"). */
function schemaError (message: string): Error {
  return new Error(formatStructuredError(createStructuredError('SCHEMA_ERROR', message)))
}

/** MCP 2.x (@modelcontextprotocol/server) synchronous duplicate-registration messages — message text verified identical to the v1 line in the published 2.6.0 dist (research D6). */
const DUPLICATE_REGISTRATION_MESSAGE = /^(Tool|Resource)(?: template)? (.+) is already registered$/

/**
 * T021/US3 — converts a duplicate registration detected by the SDK into the canonical
 * REGISTRATION_CONFLICT envelope error (contract §Codes: the case "should be rare"). Detection
 * happens at registration time because `schemaToMcp` is synchronous and the SDK exposes no
 * synchronous public introspection of registered names — the SDK's own atomic check IS the
 * preflight here. Artifacts registered before detection stay on the server (inherent to converting
 * a synchronous API; normal intra-schema collisions are already resolved with ordinal suffixes).
 * Non-duplicate failures propagate unchanged so unrelated bugs are never masked.
 */
function asRegistrationConflict (error: unknown): Error | undefined {
  if (!(error instanceof Error)) {
    return undefined
  }
  const match = DUPLICATE_REGISTRATION_MESSAGE.exec(error.message)
  if (match == null) {
    return undefined
  }
  const [, kind, name] = match
  const message = kind === 'Tool'
    ? `tool '${name}' já registrada em contexto externo`
    : `resource '${name}' já registrado em contexto externo`
  return new Error(formatStructuredError(createStructuredError('REGISTRATION_CONFLICT', message)))
}

/** Runs one registration stage, converting SDK duplicate detection into REGISTRATION_CONFLICT. */
function registerSafely (register: () => void): void {
  try {
    register()
  } catch (error) {
    throw asRegistrationConflict(error) ?? error
  }
}

/**
 * Registers automatically on the McpServer the artifacts derived from the GraphQL schema:
 * operation fields as tools (US1) and type-derived resources/templates (US2). Deterministic
 * operation; the received schema is not mutated. Error hardening (US3): strict validation happens
 * inside tool callbacks (T020) and registration duplicates are converted here (T021), keeping the
 * public contract stable (contracts/public-api.md).
 */
export function schemaToMcp (options: SchemaToMcpOptions): void {
  if (options === null || typeof options !== 'object') {
    throw schemaError('opções ausentes ou inválidas')
  }
  const schema = (options as Partial<SchemaToMcpOptions>).schema
  const mcpServer = (options as Partial<SchemaToMcpOptions>).mcpServer

  if (!(schema instanceof GraphQLSchema)) {
    throw schemaError('schema GraphQL inválido recebido na configuração do servidor')
  }
  if (!(mcpServer instanceof McpServer)) {
    throw schemaError('servidor MCP inválido recebido na configuração do servidor')
  }

  const registry: MappingRegistry = createMappingRegistry()

  // Campos de operação em ordem determinística: visitação alfabética do typeMap e, dentro
  // de cada tipo raiz de operação, campos também ordenados. Internos (`__`*) excluídos (§1).
  const targets: OperationToolTarget[] = []
  for (const typeName of sortedTypeNames(schema.getTypeMap())) {
    const type = schema.getType(typeName)
    if (!(type instanceof GraphQLObjectType)) {
      continue
    }

    let operationKind: 'QUERY' | 'MUTATION' | undefined
    if (schema.getQueryType() === type) {
      operationKind = 'QUERY'
    } else if (schema.getMutationType() === type) {
      operationKind = 'MUTATION'
    }
    if (operationKind === undefined) {
      continue
    }

    const fields = type.getFields()
    for (const fieldName of Object.keys(fields).sort()) {
      if (fieldName.startsWith('__')) {
        continue
      }
      targets.push({
        operationKind,
        graphQLTypeName: typeName,
        fieldName,
        field: fields[fieldName],
        toolName: '' // resolvido abaixo em bloco único determinístico
      })
    }
  }

  // Nomes kebab-case com colisão resolvida por sufixo ordinal na ordem de visitação (§2 regra 2).
  const uniqueNames = resolveUniqueNames(targets.map((t) => t.fieldName))
  targets.forEach((target, index) => {
    target.toolName = uniqueNames[index]
  })

  // Registration stages wrapped (T021): SDK duplicate detection is converted into the canonical
  // REGISTRATION_CONFLICT error; any other failure propagates unchanged. Feature 005 (D1): o
  // contexto opcional é repassado a AMBOS os registradores — tools e resources executam com o
  // mesmo `contextValue` da troca (o omitted ⇒ undefined = comportamento atual, G-C3).
  const contextValue = (options as Partial<SchemaToMcpOptions>).contextValue
  registerSafely(() => registerOperationTools({ schema, mcpServer, registry, targets, contextValue }))

  // US2: static resources per catalogable type + §6 templates for id-identifiable object
  // types. Same deterministic visitation (alphabetical) and the same MappingRegistry.
  registerSafely(() => registerResources({ schema, mcpServer, registry, contextValue }))
}
