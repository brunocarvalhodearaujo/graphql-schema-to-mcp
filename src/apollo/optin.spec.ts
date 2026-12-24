/**
 * Testes do opt-in total (T012 — US3; FR-005/FR-006, US3 cenários 1–2).
 * Fonte de verdade: contracts/apollo-plugin.md G1/G7, data-model.md § 4 e research D2.
 * Provas: (a) importar a superfície pública não abre porta nem cria listener;
 * (b) guard estático — nenhum módulo de implementação em src/ importa `@apollo/server`;
 * (c) a superfície pré-existente (`schemaToMcp`) permanece exportada e funcional.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { schemaToMcp } from '../index';

const SRC_ROOT = path.join(__dirname, '..');

/** Lista recursiva dos arquivos .ts de implementação (exclui specs — ver tasks.md, adaptação 2). */
function listImplementationFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listImplementationFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
      files.push(full);
    }
  }
  return files;
}

describe('US3 — opt-in total, zero breaking change', () => {
  it('(a) importar ../index não cria servidor HTTP nem abre porta (G1)', () => {
    const createServerSpy = jest.spyOn(http, 'createServer');

    try {
      // Reavaliação isolada da superfície pública: nenhuma chamada de bind no caminho de import.
      jest.isolateModules(() => {
        jest.requireActual('../index');
      });

      expect(createServerSpy).not.toHaveBeenCalled();
    } finally {
      createServerSpy.mockRestore();
    }
  });

  it('(b) nenhum módulo de implementação em src/ importa @apollo/server (D2, guard estático)', () => {
    const forbidden = /(?:from\s+['"]|require\(\s*['"])@apollo\/server/;
    const offenders: string[] = [];

    for (const file of listImplementationFiles(SRC_ROOT)) {
      const content = fs.readFileSync(file, 'utf8');
      if (forbidden.test(content)) {
        offenders.push(path.relative(SRC_ROOT, file));
      }
    }

    // Sanidade do guard: ele realmente varre arquivos (não pode passar com varredura vazia).
    expect(listImplementationFiles(SRC_ROOT).length).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
  });

  it('(c) superfície pública existente permanece exportada e funcional (G7)', () => {
    const surface = jest.requireActual('../index') as Record<string, unknown>;

    // schemaToMcp e o plugin opt-in coexistem na mesma superfície aditiva.
    expect(typeof surface.schemaToMcp).toBe('function');
    expect(typeof surface.apolloMcpPlugin).toBe('function');

    // O comportamento central (mapeamento determinístico) não mudou com a feature.
    expect(() => schemaToMcp({ schema: null as never, mcpServer: null as never })).toThrow(
      /\[graphql-schema-to-mcp\] SCHEMA_ERROR:/
    );
  });
});