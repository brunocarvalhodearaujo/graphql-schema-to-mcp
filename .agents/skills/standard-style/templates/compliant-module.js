/**
 * Copyright (c) 2026-present, Bruno Carvalho de Araujo.
 * All rights reserved.
 *
 * This source code is licensed under the license found in the LICENSE file in
 * the root directory of this source tree.
 */

import { strict as assert } from 'node:assert'

/**
 * Scaffold de módulo aderente ao Standard Style (skill `standard-style`).
 * Copie este arquivo como base para novos módulos JS/TS e adapte nomes/docs.
 * Valide sempre com: npx standard <arquivo> | npx ts-standard <arquivo>
 */

const DEFAULT_LIMIT = 10

/**
 * Retorna um relatório simples de itens, sem efeitos colaterais.
 *
 * @param {Array<{ id: number | string, title: string }>} items - Coleção de entrada.
 * @param {number} [limit] - Máximo de itens no relatório.
 * @returns {{ total: number, titles: string[] }} Relatório com contagem e títulos.
 */
export function buildReport (items, limit = DEFAULT_LIMIT) {
  assert.ok(Array.isArray(items), 'items deve ser um array')

  const safeLimit = Math.max(0, Number.parseInt(limit, 10) || 0)

  if (safeLimit === 0) {
    return { total: items.length, titles: [] }
  }

  const selected = items.slice(0, safeLimit)
  const titles = selected.map(item => item.title ?? '')

  return {
    total: selected.length,
    titles
  }
}

/**
 * Classe de exemplo demonstrando convenções do repo (modelos estendem classe base;
 * aqui é apenas scaffold autocontido).
 */
export class Registry {
  constructor (name) {
    this.name = name
    this.entries = []
  }

  add (entry) {
    if (!this.entries.includes(entry)) {
      this.entries.push(entry)
    }

    return this
  }

  count () {
    return this.entries.length
  }
}

// Demonstração de igualdade estrita + aspas simples + sem ponto e vírgula:
export const isEmpty = value => value === undefined || value === null
