/**
 * Conversão recursiva de tipos GraphQL → zod v4 (T009).
 * Fonte de verdade: contracts/schema-mapping.md §3–§4 + data-model.md §3 (ArgumentBinding).
 *
 * Regras do graphql-2-json-schema reimplementadas sobre a AST do graphql ^17, sem torná-lo
 * dependência (research D4 — YAGNI da constituição). Decisões locais documentadas no contrato:
 * - A chave do shape zod usa o nome GraphQL do argumento (§2 normaliza apenas nomes/URIs de
 *   artefatos MCP, não chaves internas de validação).
 * - ID mapeia para z.string() (sem opção "both" — §3).
 * - Union/interface em argumento → z.unknown() + description dos concretos; nunca se inventa
 *   validação estrutural (§4 / FR-005).
 */

import {
  GraphQLEnumType,
  GraphQLInputField,
  GraphQLInputObjectType,
  GraphQLInterfaceType,
  GraphQLList,
  GraphQLNamedType,
  GraphQLNonNull,
  GraphQLSchema,
  GraphQLUnionType,
  getNullableType,
  valueFromAST,
} from 'graphql';
import type { ConstValueNode, GraphQLArgument, GraphQLInputType } from 'graphql';
import { z } from 'zod';
import type { ZodType } from 'zod';

/** Ligação entre um argumento/campo de entrada do GraphQL e sua validação zod (data-model §3). */
export interface ArgumentBinding {
  /** Nome GraphQL do argumento — chave do shape zod da tool. */
  graphQLName: string;
  /** true quando o tipo é non-null (`T!`) — sem `.optional()` (FR-004). */
  isRequired: boolean;
  /** Valor JS convertido do default da SDL, quando presente (FR-003). */
  defaultValue?: unknown;
  /** Descrição preservada da SDL; para union/interface sintetiza os concretos possíveis. */
  description?: string;
  /** Schema zod resultante da conversão recursiva (§4). */
  zodField: ZodType;
}

/** Estrutura mínima compartilhada por GraphQLArgument e GraphQLInputField. */
type InputValueSource = GraphQLArgument | GraphQLInputField;

/** Texto descritivo dos tipos concretos de um union/interface (`Thing = Todo | Note`). */
function abstractMembersText(schema: GraphQLSchema, abstractType: GraphQLUnionType | GraphQLInterfaceType): string {
  const members =
    abstractType instanceof GraphQLUnionType
      ? schema.getPossibleTypes(abstractType).map((t) => t.name)
      : // Interfaces resolvem implementações via getImplementations (objetos concretos que a implementam).
        schema.getImplementations(abstractType).objects.map((t) => t.name);
  return `${abstractType.name} = ${members.join(' | ')}`;
}

/** Default literal da SDL: caminho canônico é `astNode.defaultValue` (data-model §3). */
function defaultLiteralOf(value: InputValueSource): ConstValueNode | undefined {
  const fromAst = value.astNode?.defaultValue;
  if (fromAst) return fromAst;
  // Fallback para schemas construídos programaticamente (graphql-js ≥17 expõe `default` público).
  const runtimeDefault = value.default;
  return runtimeDefault && 'literal' in runtimeDefault ? runtimeDefault.literal : undefined;
}

/** Default programático sem literal AST (fora do fluxo buildSchema/extendSchema — raro). */
function defaultRuntimeOf(value: InputValueSource): { hasRuntimeDefault: boolean; value: unknown } {
  const d = value.default;
  if (!d || ('literal' in d && d.literal !== undefined)) return { hasRuntimeDefault: false, value: undefined };
  return { hasRuntimeDefault: 'value' in d, value: 'value' in d ? d.value : undefined };
}

/** Schema zod base de um escalar/enum (§3 e §4 linha enum). */
function leafSchemaFor(named: GraphQLNamedType): ZodType {
  if (named instanceof GraphQLEnumType) {
    // Valores na ordem da SDL; enum vazio é patológico → z.never() rejeita tudo com clareza.
    const values = named.getValues().map((v) => v.value);
    return values.length > 0 ? z.enum(values as [string, ...string[]]) : z.never();
  }
  switch (named.name) {
    case 'String':
    case 'ID':
      // ID referencia string — decisão própria documentada no §3 do contrato.
      return z.string();
    case 'Int':
      return z.number().int();
    case 'Float':
      return z.number();
    case 'Boolean':
      return z.boolean();
    default:
      // Escalar customizado sem mapeamento conhecido: conservador (§1/§3 do contrato).
      return z.unknown().describe(named.name);
  }
}

/**
 * Converte recursivamente um tipo de entrada. `enclosedNonNull` indica se a posição atual
 * não pode ser nula (envolvida por NonNull) — controla quando aplicar `.nullable()`.
 */
function inputTypeToZod(
  type: GraphQLInputType,
  enclosedNonNull: boolean,
  schema: GraphQLSchema
): ZodType {
  if (type instanceof GraphQLNonNull) {
    // Wrapper non-null: a posição passa a ser obrigatória; o interior herda o resto.
    return inputTypeToZod(type.ofType, true, schema);
  }

  if (type instanceof GraphQLList) {
    // Itens da lista não herdam a nulabilidade externa — cada wrapper decide (§4).
    const items = inputTypeToZod((type as GraphQLList<GraphQLInputType>).ofType, false, schema);
    const arr = z.array(items);
    return enclosedNonNull ? arr : arr.nullable();
  }

  const named = type as GraphQLNamedType;

  if (named instanceof GraphQLInputObjectType) {
    // Campos ordenados deterministicamente; regras internas idênticas às de argumentos.
    const fields = named.getFields();
    const shape: Record<string, ZodType> = {};
    for (const key of Object.keys(fields).sort()) {
      shape[key] = valueToZod(fields[key], schema);
    }
    const obj = z.object(shape);
    return enclosedNonNull ? obj : obj.nullable();
  }

  if (named instanceof GraphQLUnionType || named instanceof GraphQLInterfaceType) {
    // Validação estrutural de union/interface não é expressável em zod: unknown + descrição.
    // unknown já é permissivo por definição — não acrescentamos .nullable() aqui.
    return z.unknown().describe(abstractMembersText(schema, named));
  }

  const leaf = leafSchemaFor(named);
  return enclosedNonNull ? leaf : leaf.nullable();
}

/**
 * Zod completo de um valor de entrada (argumento de campo ou field de input object),
 * incluindo os modificadores de raiz: `.default(...)` quando há default na SDL e
 * `.optional()` quando o valor pode ser omitido (§4 linha defaults / FR-004).
 */
function valueToZod(value: InputValueSource, schema: GraphQLSchema): ZodType {
  const required = value.type instanceof GraphQLNonNull;
  // Posição raiz com nulabilidade controlada pelos modificadores abaixo.
  let zodField = inputTypeToZod(value.type, false, schema);

  if (required) return zodField; // Non-null: nunca opcional (defaults em non-null são inválidos na SDL).

  const literal = defaultLiteralOf(value);
  if (literal !== undefined) {
    // Default da SDL → .default(valor convertido); ausente vira o default no parse.
    return zodField.default(valueFromAST(literal, getNullableType(value.type) as GraphQLInputType));
  }
  const runtime = defaultRuntimeOf(value);
  if (runtime.hasRuntimeDefault) {
    return zodField.default(runtime.value);
  }

  // Omitível: opcional + aceita null explícito (tipo nullable no GraphQL).
  return zodField.optional();
}

/**
 * Converte um argumento (ou field de input object) em ArgumentBinding com todos os metadados
 * preservados da SDL (data-model §3; FR-003/FR-004). `schema` é necessário para resolver os
 * concretos de unions/interfaces e manter o mapeamento determinístico (Princípio I).
 */
export function argumentToBinding(value: InputValueSource, schema: GraphQLSchema): ArgumentBinding {
  const isRequired = value.type instanceof GraphQLNonNull;

  // defaultValue: valor JS convertido do default da SDL (undefined quando ausente).
  let defaultValue: unknown;
  const literal = defaultLiteralOf(value);
  if (literal !== undefined) {
    defaultValue = valueFromAST(literal, getNullableType(value.type) as GraphQLInputType);
  } else {
    const runtime = defaultRuntimeOf(value);
    if (runtime.hasRuntimeDefault) defaultValue = runtime.value;
  }

  // description: preserva a SDL; para union/interface sintetiza os concretos possíveis (§4).
  let description = value.description ?? undefined;
  const rootNamed = getNullableType(value.type);
  if (rootNamed instanceof GraphQLUnionType || rootNamed instanceof GraphQLInterfaceType) {
    description = description ?? abstractMembersText(schema, rootNamed);
  }

  return {
    graphQLName: value.name,
    isRequired,
    ...(defaultValue !== undefined ? { defaultValue } : {}),
    ...(description !== undefined ? { description } : {}),
    zodField: valueToZod(value, schema),
  };
}
