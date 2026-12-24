/**
 * Registro de campos de Query/Mutation como tools MCP (T011 — US1).
 * Fonte de verdade: contracts/schema-mapping.md §5 (campos de operação → tools) e
 * data-model.md OperationEntry/ArgumentBinding/MappingRegistry.
 *
 * Decisões locais documentadas (rastreabilidade, Princípio I da constituição):
 * - Origem de cada registro: `{ graphQLTypeName, fieldName }` chega via `OperationToolTarget`
 *   e é gravada no MappingRegistry (`byGraphQLOpName`) — qualquer tool publicada é
 *   rastreável até o elemento do SDL que a originou.
 * - O shape registrado junto ao SDK é propositalmente permissivo (`z.unknown()` com
 *   `.describe(...)`/`.default(...)`/`.optional()`): o pré-parse do SDK v1.32.3 (validateToolInput)
 *   intercepta falhas de validação ANTES do callback e as devolve com mensagem própria —
 *   fora do envelope canônico do contrato de erros. A validação estrita (shape zod real de
 *   type-to-zod) + envelope `INVALID_INPUT` pertencem à US3 (T019/T020); ver nota no callback.
 * - Args via variáveis GraphQL (`$nome: Tipo` com tipo de `arg.type.toString()`): execução
 *   coerente para todos os kinds (escalar/enum/lista/input object) sem usar o API obsoleto
 *   `astFromValue` (removido no v18). Argumento omitido ⇒ fora do documento ⇒ o próprio
 *   executor GraphQL aplica o default da SDL (§4 linha defaults; comportamento verificado).
 * - Shape vazio (tool sem args) é registrado com `{}` — equivalente em runtime ao overload
 *   de zero argumentos do SDK (verificado: callback recebe `{}`), mantendo caminho único.
 */

import {
  GraphQLEnumType,
  GraphQLInterfaceType,
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLScalarType,
  GraphQLUnionType,
} from 'graphql';
import type { GraphQLOutputType, GraphQLArgument } from 'graphql';
import type { GraphQLField } from 'graphql';
import { graphql } from 'graphql';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ZodType } from 'zod';
import { argumentToBinding, type ArgumentBinding } from '../mapping/type-to-zod';
import { compareAlphabetically } from '../mapping/naming';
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
  field: GraphQLField;
  /** Nome MCP publicado (kebab-case estável, já com colisão resolvida pelo orquestrador). */
  toolName: string;
}

export interface RegisterOperationToolsOptions {
  schema: GraphQLSchema;
  mcpServer: McpServer;
  registry: MappingRegistry;
  targets: readonly OperationToolTarget[];
}

/** Descreve o tipo GraphQL de um argumento para o campo do inputSchema registrado. */
function describeArgType(binding: ArgumentBinding, typeText: string): string {
  // Descrição da SDL tem precedência; union/interface já trazem os concretos sintetizados
  // (type-to-zod §4). Sem nada na SDL → representação do tipo (`ID!`, `[String!]`…).
  return binding.description ?? typeText;
}

/** Remove wrappers NonNull/List até chegar ao tipo nomeado — a seleção é idêntica para ambos. */
function unwrapToNamed(type: GraphQLOutputType) {
  let current = type;
  while (current instanceof GraphQLNonNull || current instanceof GraphQLList) {
    current = current.ofType as typeof current;
  }
  return current;
}

/**
 * Seleção de retorno determinística (§5 regra 2): escalares/enums não recebem subseleção;
 * objetos selecionam todos os campos internos ordenados alfabeticamente; unions/interfaces
 * usam fragmentos inline pelos tipos concretos em ordem alfabética. Guardas: ciclos
 * recursivos e listas de membros vazias caem para `__typename` (documento sempre válido).
 */
function buildSelectionSet(outputType: GraphQLOutputType, schema: GraphQLSchema, seen: Set<string>): string {
  const named = unwrapToNamed(outputType);

  if (named instanceof GraphQLScalarType || named instanceof GraphQLEnumType) {
    return ''; // folha escalar/enum: sem subseleção
  }

  if (seen.has(named.name)) {
    return ' { __typename }'; // tipo recursivo já em seleção — evita documento infinito
  }
  seen.add(named.name);

  if (named instanceof GraphQLObjectType) {
    const fields = named.getFields();
    const parts = Object.keys(fields)
      .filter((f) => !f.startsWith('__')) // nunca seleciona internals (§1)
      .sort()
      .map((f) => `${f}${buildSelectionSet(fields[f].type, schema, seen)}`)
      .join(' ');
    return parts.length > 0 ? ` { ${parts} }` : ' { __typename }';
  }

  // Union/interface (§7): concretos via getPossibleTypes/getImplementations, ordem alfabética.
  if (named instanceof GraphQLUnionType || named instanceof GraphQLInterfaceType) {
    const concrete =
      named instanceof GraphQLUnionType
        ? schema.getPossibleTypes(named)
        : schema.getImplementations(named).objects;
    const sorted = [...concrete].sort((a, b) => compareAlphabetically(a.name, b.name));
    if (sorted.length === 0) return ' { __typename }'; // interface sem implementações (schemas programáticos)
    return ` { ${sorted.map((m) => `... on ${m.name}${buildSelectionSet(m, schema, seen)}`).join(' ')} }`;
  }

  // Nenhum tipo nomeado restante é selecionável: as posições de saída válidas sempre caem nos
  // ramos acima. Defensivo (schemas programáticos fora do contrato — ex.: input object em
  // posição de saída): degrada para __typename, mantendo um documento sempre bem-formado.
  return ' { __typename }';
}

/** Par (argumento GraphQL, binding derivado) — bindings são sempre derivados dos args do campo. */
interface ArgEntry {
  arg: GraphQLArgument;
  binding: ArgumentBinding;
}

/** Constrói o documento GraphQL executado pela tool: verbo + nome de operação + args como variáveis. */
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
  const { schema, mcpServer, registry, targets } = options;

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
      const provided = args as Record<string, unknown>;

      // TODO(T020/US3): validação estrita com `bindings` → envelope INVALID_INPUT antes de
      // executar; hoje o shape registrado é permissivo e a execução segue adiante (§5 regra 2).
      const { source, variableValues } = buildOperationDocument(target, schema, entries, provided);
      const result = await graphql({ schema, source, variableValues });

      // §5 regra 2 (leitura literal): content[] com JSON.stringify(result.data ?? result.errors ?? null).
      // O `?? null` final é defensivo e documentado: graphql() sempre devolve data ou errors pelo
      // contrato público (parse/validação/execução preenchem ao menos um) — o ramo não executa via
      // API real, mas a fórmula é fixada literalmente pelo §5 regra 2 do contrato de mapeamento.
      return { content: [{ type: 'text', text: JSON.stringify(result.data ?? result.errors ?? null) }] };
    });
  }
}