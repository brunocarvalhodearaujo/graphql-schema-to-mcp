/**
 * Registro auditável da conversão schema GraphQL → artefatos MCP (T012, data-model §5).
 * Artefato interno — NÃO faz parte da superfície pública (contracts/public-api.md expõe
 * apenas `schemaToMcp`/`SchemaToMcpOptions`). Cada entrada responde "de qual elemento do
 * SDL saiu este registro?" (rastreabilidade, Princípio I da constituição) e alimenta os
 * testes de contrato por regra (contracts/schema-mapping.md §8).
 */

/** Uma linha do registro por artefato MCP criado (tool ou resource). */
export interface RegistryEntry {
  kind: 'tool' | 'resource';
  /** Nome publicado da tool; para resources, a URI estática (`graphql://types/todo`). */
  name: string;
  /** URI de template quando `kind = 'resource'` e o artefato é parametrizado (§6). */
  uri?: string;
  description?: string;
}

export interface MappingRegistry {
  entries: RegistryEntry[];
  /**
   * `TypeName.campo` GraphQL → nome MCP publicado. A qualificação pelo tipo evita colisão
   * entre campos homônimos de Query e Mutation (rastreabilidade determinística, §8).
   */
  byGraphQLOpName: Map<string, string>;
}

/** Registro vazio — preenchido deterministicamente durante o processamento do typeMap. */
export function createMappingRegistry(): MappingRegistry {
  return { entries: [], byGraphQLOpName: new Map<string, string>() };
}