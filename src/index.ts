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

