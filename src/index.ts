/**
 * Copyright (c) 2026-present, Bruno Carvalho de Araujo.
 * All rights reserved.
 *
 * This source code is licensed under the license found in the LICENSE file in
 * the root directory of this source tree.
 */

/**
 * Superfície pública do pacote (T013 — contracts/public-api.md).
 * Apenas a assinatura contratual é exposta; tipos internos (MappingRegistry, envelopes)
 * permanecem implementation detail — mudanças neles não são regidas pelo contrato público.
 */

export { schemaToMcp } from './schema-to-mcp';
export type { SchemaToMcpOptions } from './schema-to-mcp';

/**
 * Integração opt-in com Apollo Server (feature 004 — contracts/apollo-plugin.md).
 * Superfície ADITIVA e retrocompatível: `schemaToMcp` e os tipos acima permanecem inalterados;
 * nenhum destes exports abre porta nem carrega `@apollo/server` até `serverWillStart` rodar.
 */
export { apolloMcpPlugin } from './apollo/plugin';
export type { ApolloServerPluginLike } from './apollo/plugin';
export type { ApolloMcpPluginOptions } from './apollo/options';

/**
 * Feature 005 — contexto de requisição no apolloMcpPlugin (aditivo, G-C3): o tipo da factory
 * `context` é exportado para que consumidores TypeScript tipem seu valor de contexto.
 */
export type { ApolloMcpContextFactory } from './apollo/options';

