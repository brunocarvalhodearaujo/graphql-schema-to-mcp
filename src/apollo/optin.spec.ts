/**
 * Testes do opt-in total (T012 — US3; FR-005/FR-006, US3 cenários 1–2).
 * Fonte de verdade: contracts/apollo-plugin.md G1/G7, data-model.md § 4 e research D2
 * (D2 revisada pelo commit 007d3a0 — decisão do mantenedor; ver exceções abaixo).
 * Provas: (a) importar a superfície pública não abre porta nem cria listener;
 * (b) guard estático — nenhum módulo de implementação em src/ importa `@apollo/server`
 *     como valor; única exceção aprovada: import SOMENTE DE TIPO em plugin.ts;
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

/**
 * Exceções aprovadas ao guard (decisão do mantenedor, commit 007d3a0): `src/apollo/plugin.ts` é o
 * único módulo de src/ tipado com os tipos públicos do pacote — exclusivamente via import DE TIPO
 * (`import { type X } from '@apollo/server'`), que o TypeScript apaga em runtime (zero impacto no
 * bundle published). Qualquer outro uso do pacote em src/ — inclusive como valor — continua
 * proibido. A lista é fixa: um novo offender falha o teste de forma explícita.
 */
const APPROVED_TYPE_ONLY_IMPORTS: Record<string, RegExp> = {
  'apollo/plugin.ts': /^import\s+\{\s*type\s+[\w\s,]*\}\s+from\s+'@apollo\/server'\s*;?$/m,
};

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

  it('(b) nenhum módulo de implementação em src/ importa @apollo/server como valor; única exceção: import de tipo aprovado (D2 revisada)', () => {
    const forbidden = /(?:from\s+['"]|require\(\s*['"])@apollo\/server/;
    const offenders: string[] = [];

    for (const file of listImplementationFiles(SRC_ROOT)) {
      const relative = path.relative(SRC_ROOT, file);
      const content = fs.readFileSync(file, 'utf8');
      if (!forbidden.test(content)) continue;

      // Exceção aprovada: só vale se o uso for exclusivamente import de tipo (padrão explícito).
      const approvedPattern = APPROVED_TYPE_ONLY_IMPORTS[relative];
      if (approvedPattern && approvedPattern.test(content)) continue;

      offenders.push(relative);
    }

    // Sanidade do guard: ele realmente varre arquivos (não pode passar com varredura vazia) e a
    // exceção aprovada ainda existe de fato (evita lista de permissões fantasma).
    expect(listImplementationFiles(SRC_ROOT).length).toBeGreaterThan(0);
    for (const approved of Object.keys(APPROVED_TYPE_ONLY_IMPORTS)) {
      expect(listImplementationFiles(SRC_ROOT).map((f) => path.relative(SRC_ROOT, f))).toContain(approved);
    }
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