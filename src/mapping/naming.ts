/**
 * Regras de nome determinísticas (T008).
 * Fonte de verdade: contracts/schema-mapping.md §2 e data-model.md (TypeDescriptor.graphQLName,
 * OperationEntry.toolName). Nomes publicados são estáveis — renomear é MAJOR (constituição).
 */

import type { GraphQLNamedType } from 'graphql';

/**
 * Normaliza um nome GraphQL para kebab-case (§2 regra 1): `createTodo` → `create-todo`.
 * Determinístico: separa fronteiras camelCase e qualquer sequência de não-alfa-numéricos.
 */
export function toKebabCase(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .toLowerCase()
    .replace(/^-+|-+$/g, '');
}

/**
 * Resolve colisões com sufixo ordinal determinístico (§2 regra 2).
 * Cada nome é normalizado via toKebabCase; duplicatas ganham `-2`, `-3`, … na ordem de
 * visitação da entrada (o chamador garante ordem estável — ordenação alfabética do typeMap).
 */
export function resolveUniqueNames(names: readonly string[]): string[] {
  const issued = new Set<string>();
  return names.map((raw) => {
    const base = toKebabCase(raw);
    if (!issued.has(base)) {
      issued.add(base);
      return base;
    }
    let ordinal = 2;
    while (issued.has(`${base}-${ordinal}`)) {
      ordinal += 1;
    }
    const unique = `${base}-${ordinal}`;
    issued.add(unique);
    return unique;
  });
}

/**
 * Comparador alfabético determinístico para nomes GraphQL (tipos, args e membros de
 * union/interface). Nomes são únicos por construção do GraphQL (typeMap/args indexados por
 * nome), logo o caso de igualdade nunca ocorre — não há ramo de empate a existir/cobrir.
 */
export function compareAlphabetically(a: string, b: string): number {
  return a < b ? -1 : 1;
}

/**
 * Nomes dos tipos registráveis em ordem alfabética explícita — nunca depende da ordem de
 * `Object.keys` (§2 regra 2). Tipos internos do GraphQL (`__schema`, `__type` e demais meta-tipos
 * de introspecção: `__Type`, `__Field`, `__Directive`, …) são excluídos (§1 "tipos/internais —
 * nunca registrados", equivalente a `ignoreInternals: true`).
 */
export function sortedTypeNames(typeMap: Record<string, GraphQLNamedType>): string[] {
  return Object.keys(typeMap)
    .filter((name) => !name.startsWith('__'))
    .sort(compareAlphabetically);
}
