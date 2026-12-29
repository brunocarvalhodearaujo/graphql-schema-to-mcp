/**
 * GraphQL selection-set construction (extracted from registration/tools.ts so the
 * resource read callbacks of US2 can reuse the exact same deterministic document shape).
 * Behavior is unchanged; existing tool tests guard it end-to-end.
 */

import { GraphQLEnumType, GraphQLInterfaceType, GraphQLList, GraphQLNonNull, GraphQLObjectType, GraphQLSchema, GraphQLScalarType, GraphQLUnionType } from 'graphql'
import type { GraphQLOutputType, GraphQLNamedType, GraphQLType } from 'graphql'
import { compareAlphabetically } from './naming'

/** Remove wrappers NonNull/List até chegar ao tipo nomeado — a seleção é idêntica para ambos. */
function unwrapToNamed (type: GraphQLOutputType): GraphQLNamedType {
  let current: GraphQLType = type
  while (current instanceof GraphQLNonNull || current instanceof GraphQLList) {
    current = current.ofType
  }
  // O laço só termina em tipos nomeados (objeto/interface/union/enum/escalar/input): o cast é a
  // narração honesta do invariante de runtime que o type system não expressa via GraphQLOutputType.
  return current as GraphQLNamedType
}

/**
 * Seleção de retorno determinística (§5 regra 2): escalares/enums não recebem subseleção;
 * objetos selecionam todos os campos internos ordenados alfabeticamente; unions/interfaces
 * usam fragmentos inline pelos tipos concretos em ordem alfabética. Guardas: ciclos
 * recursivos e listas de membros vazias caem para `__typename` (documento sempre válido).
 */
export function buildSelectionSet (outputType: GraphQLOutputType, schema: GraphQLSchema, seen: Set<string>): string {
  const named = unwrapToNamed(outputType)

  if (named instanceof GraphQLScalarType || named instanceof GraphQLEnumType) {
    return '' // folha escalar/enum: sem subseleção
  }

  if (seen.has(named.name)) {
    return ' { __typename }' // tipo recursivo já em seleção — evita documento infinito
  }
  seen.add(named.name)

  if (named instanceof GraphQLObjectType) {
    const fields = named.getFields()
    const parts = Object.keys(fields)
      .filter((f) => !f.startsWith('__')) // nunca seleciona internals (§1)
      .sort()
      .map((f) => `${f}${buildSelectionSet(fields[f].type, schema, seen)}`)
      .join(' ')
    return parts.length > 0 ? ` { ${parts} }` : ' { __typename }'
  }

  // Union/interface (§7): concretos via getPossibleTypes/getImplementations, ordem alfabética.
  if (named instanceof GraphQLUnionType || named instanceof GraphQLInterfaceType) {
    const concrete = named instanceof GraphQLUnionType
      ? schema.getPossibleTypes(named)
      : schema.getImplementations(named).objects
    const sorted = [...concrete].sort((a, b) => compareAlphabetically(a.name, b.name))
    if (sorted.length === 0) {
      return ' { __typename }' // interface sem implementações (schemas programáticos)
    }
    return ` { ${sorted.map((m) => `... on ${m.name}${buildSelectionSet(m, schema, seen)}`).join(' ')} }`
  }

  // Nenhum tipo nomeado restante é selecionável: as posições de saída válidas sempre caem nos
  // ramos acima. Defensivo (schemas programáticos fora do contrato — ex.: input object em
  // posição de saída): degrada para __typename, mantendo um documento sempre bem-formado.
  return ' { __typename }'
}
