/**
 * Registro de campos de Query/Mutation como tools MCP (T011 — US1).
 * Fonte de verdade: contracts/schema-mapping.md §5 (campos de operação → tools) e
 * data-model.md OperationEntry/ArgumentBinding/MappingRegistry.
 *
 * Decisões locais documentadas (rastreabilidade, Princípio I da constituição):
 * - Origem de cada registro: `{ graphQLTypeName, fieldName }` chega via `OperationToolTarget`
 *   e é gravada no MappingRegistry (`byGraphQLOpName`) — qualquer tool publicada é
 *   rastreável até o elemento do SDL que a originou.
 * - The shape registered with the SDK is deliberately permissive (`z.unknown()` with
 *   `.describe(...)`/`.default(...)`/`.optional()`): the SDK v1.32.3 pre-parse (validateToolInput)
 *   intercepts validation failures BEFORE the callback and returns its own message — outside the
 *   canonical error envelope. That is why strict validation (T020/US3) happens INSIDE the callback,
 *   using the zod derived from the SDL (`ArgumentBinding.zodField`): a failure becomes an
 *   `INVALID_INPUT` envelope with `field=` before any GraphQL execution (quickstart V3).
 * - Args via variáveis GraphQL (`$nome: Tipo` com tipo de `arg.type.toString()`): execução
 *   coerente para todos os kinds (escalar/enum/lista/input object) sem usar o API obsoleto
 *   `astFromValue` (removido no v18). Argumento omitido ⇒ fora do documento ⇒ o próprio
 *   executor GraphQL aplica o default da SDL (§4 linha defaults; comportamento verificado).
 * - Shape vazio (tool sem args) é registrado com `{}` — equivalente em runtime ao overload
 *   de zero argumentos do SDK (verificado: callback recebe `{}`), mantendo caminho único.
 */

import { graphql } from 'graphql';
import type { GraphQLArgument, GraphQLField, GraphQLSchema } from 'graphql';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { ZodType } from 'zod';
import { createStructuredError, formatStructuredError, type StructuredErrorCode } from '../errors';
import { argumentToBinding, type ArgumentBinding } from '../mapping/type-to-zod';
import { compareAlphabetically } from '../mapping/naming';
import { buildSelectionSet } from '../mapping/selection-set';
import type { MappingRegistry } from './registry';

/** Campo de operação já resolvido pelo orquestrador, em ordem determinística de visitação. */
export interface OperationToolTarget {
  /** Determina o verbo do documento executado (query vs mutation). */
  operationKind: 'QUERY' | 'MUTATION';
  /** Nome do tipo raiz (`Query`/`Mutation` ou equivalentes nomeados no schema). */
  graphQLTypeName: string;
  /** Nome GraphQL do campo — origem do registro no MappingRegistry. */
  fieldName: string;
  /** Campo resolvido (args + tipo de retorno). */
  field: GraphQLField<any, any>;
  /** Nome MCP publicado (kebab-case estável, já com colisão resolvida pelo orquestrador). */
  toolName: string;
}

export interface RegisterOperationToolsOptions {
  schema: GraphQLSchema;
  mcpServer: McpServer;
  registry: MappingRegistry;
  targets: readonly OperationToolTarget[];
  /**
   * Contexto GraphQL repassado ao executor (feature 005, research D1 / data-model.md § 4).
   * Opcional e aditivo: ausente ⇒ `undefined` no executor = comportamento pré-feature (G-C3).
   */
  contextValue?: unknown;
}

/** Descreve o tipo GraphQL de um argumento para o campo do inputSchema registrado. */
function describeArgType(binding: ArgumentBinding, typeText: string): string {
  // Descrição da SDL tem precedência; union/interface já trazem os concretos sintetizados
  // (type-to-zod §4). Sem nada na SDL → representação do tipo (`ID!`, `[String!]`…).
  return binding.description ?? typeText;
}

/** Par (argumento GraphQL, binding derivado) — bindings são sempre derivados dos args do campo. */
interface ArgEntry {
  arg: GraphQLArgument;
  binding: ArgumentBinding;
}

/** Canonical error result visible to the client (error contract §Formato): `isError: true` + one-line envelope. */
function toolError(
  code: StructuredErrorCode,
  message: string,
  details?: Record<string, unknown>
): { content: Array<{ type: 'text'; text: string }>; isError: true } {
  return {
    content: [{ type: 'text', text: formatStructuredError(createStructuredError(code, message, details)) }],
    isError: true,
  };
}

/**
 * FIXED deterministic EXECUTION_ERROR message for tools. We do NOT forward `GraphQLError.message`
 * to the client: in graphql-js v17 an Error thrown by a resolver is wrapped via `ensureGraphQLError`,
 * which preserves the raw message verbatim (`new GraphQLError(err.message, { originalError })`) —
 * GraphQL does NOT sanitize resolver secrets. Forwarding it would leak credentials/paths (error
 * contract Security Rules 1 and 4; V6/FR-008), which override the Rule 2 permission. The field name
 * comes from the SDL — deterministic and allowed by Rule 2.
 */
function executionFailureMessage(fieldName: string): string {
  return `operação '${fieldName}' falhou na execução`;
}

/**
 * Builds the GraphQL document executed by the tool: verb + operation name + args as variables.
 * `provided` holds values ALREADY strictly validated by zod (T020) — SDL defaults were materialized
 * during parsing (`ArgumentBinding.zodField.default(...)`), so omitted-with-default args arrive
 * explicitly while omitted-without-default stay out of the document (§4 defaults row: the executor
 * applies whatever the SDL declares).
 */
function buildOperationDocument(
  target: OperationToolTarget,
  schema: GraphQLSchema,
  entries: readonly ArgEntry[],
  provided: Record<string, unknown>
): { source: string; variableValues: Record<string, unknown> } {
  const keyword = target.operationKind === 'MUTATION' ? 'mutation' : 'query';
  // Nome de operação determinístico e sempre presente (variáveis exigem operação nomeada).
  const operationName = `${target.fieldName.charAt(0).toUpperCase()}${target.fieldName.slice(1)}`;

  const varDefs: string[] = [];
  const argRefs: string[] = [];
  const variableValues: Record<string, unknown> = {};

  for (const { arg, binding } of entries) {
    const value = provided[binding.graphQLName];
    if (value === undefined) continue; // omitido ⇒ default da SDL se aplica (§4 linha defaults)
    varDefs.push(`$${binding.graphQLName}: ${arg.type.toString()}`);
    argRefs.push(`${binding.graphQLName}: $${binding.graphQLName}`);
    variableValues[binding.graphQLName] = value;
  }

  const selection = buildSelectionSet(target.field.type, schema, new Set<string>());
  const argsText = argRefs.length > 0 ? `(${argRefs.join(', ')})` : '';
  const varsText = varDefs.length > 0 ? `(${varDefs.join(', ')})` : '';
  const source = `${keyword} ${operationName}${varsText} { ${target.fieldName}${argsText}${selection} }`;

  return { source, variableValues };
}

/**
 * Registra uma tool por campo de operação no McpServer e alimenta o MappingRegistry.
 * A ordem dos targets é garantida determinística pelo orquestrador (typeMap alfabético).
 */
export function registerOperationTools(options: RegisterOperationToolsOptions): void {
  const { schema, mcpServer, registry, targets, contextValue } = options;

  for (const target of targets) {
    // §5 regra 1: descrição da SDL ou fallback determinístico "Query: <campo>"/"Mutation: <campo>".
    const description =
      target.field.description ??
      `${target.operationKind === 'MUTATION' ? 'Mutation' : 'Query'}: ${target.fieldName}`;

    // Argumentos em ordem alfabética determinística (shape e documento). No graphql-js v17
    // `field.args` é ReadonlyArray<GraphQLArgument> — ordenamos uma cópia para não depender
    // da ordem de declaração, mantendo o shape/registro estável (§2 regra 2 / data-model Regra 1).
    const entries: ArgEntry[] = [...target.field.args]
      .sort((a, b) => compareAlphabetically(a.name, b.name))
      .map((arg) => ({ arg, binding: argumentToBinding(arg, schema) }));

    // Shape registrado (permissivo por decisão documentada no topo do arquivo): preserva o
    // default inspecionável via JSON Schema do SDK (V2/FR-003) sem interceptar valores válidos.
    // No zod v4 as chaves de objeto são obrigatórias por padrão: sem `.optional()`, o pré-parse
    // do SDK rejeita argumento omitido ("expected nonoptional") ANTES do callback — fora do
    // controle da biblioteca. Com default na SDL, `.default(v)` já cobre a ausência (V2).
    const registeredShape: Record<string, ZodType> = {};
    for (const { arg, binding } of entries) {
      let registered: ZodType = z.unknown().describe(describeArgType(binding, arg.type.toString()));
      if (binding.defaultValue !== undefined) {
        registered = registered.default(binding.defaultValue);
      } else {
        registered = registered.optional();
      }
      registeredShape[binding.graphQLName] = registered;
    }

    // Origem do registro (Princípio I): gravada no MappingRegistry antes de registrar.
    registry.entries.push({ kind: 'tool', name: target.toolName, description });
    registry.byGraphQLOpName.set(`${target.graphQLTypeName}.${target.fieldName}`, target.toolName);

    mcpServer.registerTool(target.toolName, { description, inputSchema: registeredShape }, async (args) => {
      // T020/US3 — strict per-argument validation with the SDL-derived zod. A failure returns the
      // canonical envelope BEFORE GraphQL execution: no resolver runs for invalid input (V3).
      // Messages are deterministic and safe: names/types come from the SDL (contract Rule 2); the
      // received value itself is never echoed back to the client.
      const validatedValues: Record<string, unknown> = {};
      for (const { arg, binding } of entries) {
        const providedValue = (args as Record<string, unknown>)[binding.graphQLName];
        const parsed = binding.zodField.safeParse(providedValue);
        if (!parsed.success) {
          // Missing required argument uses the contract example wording verbatim; other failures
          // point at the expected SDL type (e.g. `argumento "id" não corresponde a ID!`).
          const isMissing = providedValue === undefined && binding.isRequired;
          const message = isMissing
            ? `argumento "${binding.graphQLName}" é obrigatório e não pode ser nulo`
            : `argumento "${binding.graphQLName}" não corresponde a ${arg.type.toString()}`;
          return toolError('INVALID_INPUT', message, { field: binding.graphQLName });
        }
        validatedValues[binding.graphQLName] = parsed.data;
      }

      const { source, variableValues } = buildOperationDocument(target, schema, entries, validatedValues);
      let result;
      try {
        // Feature 005 (research D1): contextValue entregue ao executor como contexto GraphQL da
        // troca — ausente ⇒ undefined (= comportamento atual, G-C3). Nunca logado nem exposto.
        result = await graphql({ schema, source, variableValues, contextValue });
      } catch {
        // Catastrophic fallback outside the library's control: graphql() resolves with data-or-errors
        // per its public contract — this arm exists so that NOTHING raw from JS reaches the client
        // (contract Rule 1). Fixed safe message; no stack/paths.
        return toolError('EXECUTION_ERROR', executionFailureMessage(target.fieldName));
      }

      // §5 rule 2 (literal read) hardened by US3: `errors` is no longer serialized as an array in
      // content[] and instead becomes the EXECUTION_ERROR envelope — resolver/validator messages are
      // not trustworthy (see executionFailureMessage). Data missing + no errors is unreachable via
      // the public API; the `?? null` stays fixed literally by §5 rule 2.
      if (result.errors) {
        return toolError('EXECUTION_ERROR', executionFailureMessage(target.fieldName));
      }
      return { content: [{ type: 'text', text: JSON.stringify(result.data ?? null) }] };
    });
  }
}