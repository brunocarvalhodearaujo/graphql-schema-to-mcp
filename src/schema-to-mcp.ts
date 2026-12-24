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

import { GraphQLObjectType, GraphQLSchema } from 'graphql'; // valores: instanceof na validação de entradas
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'; // valor: instanceof
import { createStructuredError, formatStructuredError } from './errors';
import { resolveUniqueNames, sortedTypeNames } from './mapping/naming';
import { createMappingRegistry, type MappingRegistry } from './registration/registry';
import { registerResources } from './registration/resources';
import { registerOperationTools, type OperationToolTarget } from './registration/tools';

export interface SchemaToMcpOptions {
  /** Schema GraphQL a converter (fonte de verdade única). */
  schema: GraphQLSchema;
  /** Servidor MCP que receberá os registros. */
  mcpServer: McpServer;
}

/** Erro de desenvolvedor no servidor (uso programático incorreto): mensagem segura no formato canônico do envelope. Lançamento síncrono é aceitável neste caso — documentar no README (public-api.md "Pré-condições de entrada"). */
function schemaError(message: string): Error {
  return new Error(formatStructuredError(createStructuredError('SCHEMA_ERROR', message)));
}

/**
 * Registers automatically on the McpServer the artifacts derived from the GraphQL schema:
 * operation fields as tools (US1) and type-derived resources/templates (US2). Deterministic
 * operation; the received schema is not mutated. Error hardening (US3) integrates at this same
 * point, keeping the public contract stable (contracts/public-api.md).
 */
export function schemaToMcp(options: SchemaToMcpOptions): void {
  if (options === null || typeof options !== 'object') {
    throw schemaError('opções ausentes ou inválidas');
  }
  const schema = (options as Partial<SchemaToMcpOptions>).schema;
  const mcpServer = (options as Partial<SchemaToMcpOptions>).mcpServer;

  if (!(schema instanceof GraphQLSchema)) {
    throw schemaError('schema GraphQL inválido recebido na configuração do servidor');
  }
  if (!(mcpServer instanceof McpServer)) {
    throw schemaError('servidor MCP inválido recebido na configuração do servidor');
  }

  const registry: MappingRegistry = createMappingRegistry();

  // Campos de operação em ordem determinística: visitação alfabética do typeMap e, dentro
  // de cada tipo raiz de operação, campos também ordenados. Internos (`__`*) excluídos (§1).
  const targets: OperationToolTarget[] = [];
  for (const typeName of sortedTypeNames(schema.getTypeMap())) {
    const type = schema.getType(typeName);
    if (!(type instanceof GraphQLObjectType)) continue;

    let operationKind: 'QUERY' | 'MUTATION' | undefined;
    if (schema.getQueryType() === type) operationKind = 'QUERY';
    else if (schema.getMutationType() === type) operationKind = 'MUTATION';
    if (!operationKind) continue;

    const fields = type.getFields();
    for (const fieldName of Object.keys(fields).sort()) {
      if (fieldName.startsWith('__')) continue;
      targets.push({
        operationKind,
        graphQLTypeName: typeName,
        fieldName,
        field: fields[fieldName],
        toolName: '', // resolvido abaixo em bloco único determinístico
      });
    }
  }

  // Nomes kebab-case com colisão resolvida por sufixo ordinal na ordem de visitação (§2 regra 2).
  const uniqueNames = resolveUniqueNames(targets.map((t) => t.fieldName));
  targets.forEach((target, index) => {
    target.toolName = uniqueNames[index];
  });

  registerOperationTools({ schema, mcpServer, registry, targets });

  // US2: static resources per catalogable type + §6 templates for id-identifiable object
  // types. Same deterministic visitation (alphabetical) and the same MappingRegistry.
  registerResources({ schema, mcpServer, registry });
}