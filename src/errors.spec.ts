/**
 * Testes do contrato de erros estruturados (T004).
 * Fonte de verdade: contracts/error-contract.md + data-model.md §6 (StructuredError).
 * Cobrem o formato único `[graphql-schema-to-mcp] <CODE>: <mensagem> | field=<campo>`
 * e as regras de segurança do §Regras de segurança (nada de stack/paths/secrets no output).
 */

import type { StructuredErrorCode } from './errors'
import { ERROR_CODES, createStructuredError, formatStructuredError } from './errors'

describe('StructuredError — envelope único (error-contract.md §Formato)', () => {
  test('exemplo exato do contrato com field no details', () => {
    const err = createStructuredError(
      'INVALID_INPUT',
      'argumento "id" é obrigatório e não pode ser nulo',
      { field: 'id' }
    );
    expect(formatStructuredError(err)).toBe(
      '[graphql-schema-to-mcp] INVALID_INPUT: argumento "id" é obrigatório e não pode ser nulo | field=id'
    );
  });

  test('exemplo sem details — EXECUTION_ERROR (sem sufixo "| field=")', () => {
    const err = createStructuredError(
      'EXECUTION_ERROR',
      'execução da operação GraphQL falhou (não foi possível resolver o recurso)'
    );
    expect(formatStructuredError(err)).toBe(
      '[graphql-schema-to-mcp] EXECUTION_ERROR: execução da operação GraphQL falhou (não foi possível resolver o recurso)'
    );
  });

  test('exemplo sem details — SCHEMA_ERROR', () => {
    const err = createStructuredError(
      'SCHEMA_ERROR',
      'schema GraphQL inválido recebido na configuração do servidor'
    );
    expect(formatStructuredError(err)).toBe(
      '[graphql-schema-to-mcp] SCHEMA_ERROR: schema GraphQL inválido recebido na configuração do servidor'
    );
  });

  test('todos os codes do enum fechado formatam com o prefixo canônico', () => {
    for (const code of ERROR_CODES) {
      const out = formatStructuredError(createStructuredError(code, 'mensagem qualquer'));
      expect(out.startsWith(`[graphql-schema-to-mcp] ${code}: `)).toBe(true);
    }
  });

  test('enum fechado: createStructuredError rejeita código desconhecido (erro de desenvolvedor no servidor)', () => {
    expect(() => createStructuredError('INTERNAL_STACK' as StructuredErrorCode, 'x')).toThrow();
    expect(ERROR_CODES).toEqual([
      'INVALID_INPUT',
      'SCHEMA_ERROR',
      'EXECUTION_ERROR',
      'REGISTRATION_CONFLICT',
    ]);
  });

  test('details é preservado no objeto estruturado retornado pela factory', () => {
    const details = { field: 'id' };
    const err = createStructuredError('INVALID_INPUT', 'inválido', details);
    expect(err.code).toBe('INVALID_INPUT');
    expect(err.message).toBe('inválido');
    expect(err.details).toBe(details);
  });
});

describe('Regras de segurança (error-contract.md §Regras de segurança)', () => {
  test('output é sempre uma única linha — conteúdo multi-linha estilo stack nunca vaza como saída', () => {
    // Mensagem deliberadamente contaminada com stack-like; o envelope deve colapsar quebras de linha.
    const err = createStructuredError(
      'EXECUTION_ERROR',
      'falha interna\n    at run (/Users/bruno/Developer/graphql-schema-to-mcp/src/x.ts:12:3)\nTypeError: boom'
    );
    const out = formatStructuredError(err);
    expect(out.split('\n')).toHaveLength(1);
    expect(out).not.toMatch(/\r/);
  });

  test('chaves de details além de "field" nunca chegam ao texto visível ao cliente', () => {
    const err = createStructuredError('INVALID_INPUT', 'valor inválido', {
      field: 'token',
      secret: 'SUPER-SECRET-TOKEN-123',
      stack: 'at foo (/abs/path/x.js)',
    });
    const out = formatStructuredError(err);
    expect(out).toContain('| field=token');
    expect(out).not.toContain('SUPER-SECRET-TOKEN-123');
    expect(out).not.toContain('at foo');
  });

  test('mensagem segura não adiciona internals próprios (sem prefixos extras além do envelope)', () => {
    const out = formatStructuredError(createStructuredError('SCHEMA_ERROR', 'schema vazio'));
    expect(out.startsWith('[graphql-schema-to-mcp] SCHEMA_ERROR: ')).toBe(true); // começa no marcador canônico, sem whitespace
    expect(out).toContain('[graphql-schema-to-mcp] SCHEMA_ERROR: schema vazio');
  });
});
