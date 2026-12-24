/**
 * Type overview ("catalog entry") generation — T016 (US2).
 * Source of truth: contracts/schema-mapping.md §6–§7 and data-model.md TypeDescriptor.
 *
 * Deterministic decisions documented here (Princípio I da constituição — rastreabilidade):
 * - Catalog scope (§6 + §7): OBJECT types get their full field structure; ENUM/UNION/
 *   INTERFACE get descriptive entries (concrete values / members / implementations).
 *   SCALAR and INPUT_OBJECT are deliberately NOT cataloged: scalars carry no structural
 *   information worth publishing, and input objects are already represented through the
 *   tool inputSchema shapes produced by type-to-zod (US1/US3) — YAGNI + no consumer.
 * - Ordering: object fields sorted alphabetically (same rule as tools' selections); enum
 *   values keep GraphQL declaration order (graphql-js canonical order, stable per parsed
 *   schema and semantically meaningful for wire format); union members / interface
 *   implementations sorted alphabetically via getPossibleTypes/getImplementations.
 * - Metadata preservation (FR-003): SDL descriptions are carried verbatim when present;
 *   absent keys are omitted (not `undefined`) so the JSON payload stays clean.
 */

import {
  GraphQLEnumType,
  GraphQLInterfaceType,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLUnionType,
} from 'graphql';
import type { GraphQLNamedType } from 'graphql';
import { compareAlphabetically } from './naming';

/** One object-type field line of the overview. `type` is the SDL representation (`ID!`, `[String!]`). */
export interface FieldOverview {
  name: string;
  type: string;
  description?: string;
}

/** One enum value line (§7 "valores concretos para enums"). */
export interface EnumValueOverview {
  name: string;
  description?: string;
}

/** Discriminated union of catalog entries (data-model TypeDescriptor.resourceEntry). */
export type CatalogEntry =
  | { name: string; kind: 'OBJECT'; description?: string; fields: FieldOverview[] }
  | { name: string; kind: 'ENUM'; description?: string; values: EnumValueOverview[] }
  | { name: string; kind: 'UNION'; description?: string; members: string[] }
  | { name: string; kind: 'INTERFACE'; description?: string; implementations: string[] };

/** Adds `description` to an entry object only when the SDL provided one (no null/undefined keys). */
function maybeDescription(description: string | null | undefined): { description?: string } {
  return description == null ? {} : { description };
}

/** Alphabetically sorted concrete member names of a union/interface (§7 resolution). */
function sortedConcreteNames(schema: GraphQLSchema, type: GraphQLUnionType | GraphQLInterfaceType): string[] {
  const concrete =
    type instanceof GraphQLUnionType ? schema.getPossibleTypes(type) : schema.getImplementations(type).objects;
  return [...concrete].sort((a, b) => compareAlphabetically(a.name, b.name)).map((member) => member.name);
}

/**
 * Builds the structural overview published as static resource content (§6). Returns
 * `undefined` for types outside the catalog scope (scalars, input objects) — callers
 * filter by this result instead of duplicating kind checks.
 */
export function describeType(type: GraphQLNamedType, schema: GraphQLSchema): CatalogEntry | undefined {
  if (type instanceof GraphQLObjectType) {
    const fields = Object.keys(type.getFields())
      .sort(compareAlphabetically)
      .map((fieldName) => {
        const field = type.getFields()[fieldName];
        return { name: fieldName, type: field.type.toString(), ...maybeDescription(field.description) };
      });
    return { name: type.name, kind: 'OBJECT', fields, ...maybeDescription(type.description) };
  }

  if (type instanceof GraphQLEnumType) {
    // Declaration order on purpose: getValues() preserves the canonical GraphQL order.
    const values = type.getValues().map((value) => ({ name: value.name, ...maybeDescription(value.description) }));
    return { name: type.name, kind: 'ENUM', values, ...maybeDescription(type.description) };
  }

  if (type instanceof GraphQLUnionType || type instanceof GraphQLInterfaceType) {
    const members = sortedConcreteNames(schema, type);
    const base =
      type instanceof GraphQLUnionType
        ? { name: type.name, kind: 'UNION' as const, members }
        : { name: type.name, kind: 'INTERFACE' as const, implementations: members };
    return { ...base, ...maybeDescription(type.description) };
  }

  // SCALAR / INPUT_OBJECT (and anything else graphql-js can put in a typeMap): outside the
  // catalog scope — documented exclusion above.
  return undefined;
}
