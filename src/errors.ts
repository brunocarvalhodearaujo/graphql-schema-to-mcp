/**
 * Envelope único de erros visíveis ao cliente MCP (T007).
 * Fonte de verdade: contracts/error-contract.md + data-model.md §6 (StructuredError).
 *
 * Regras de segurança não-negociáveis (§Regras de segurança do contrato):
 * - Nunca vazar stack traces, paths de arquivo, credenciais ou mensagens JS cruas.
 * - O formatter é a única saída visível: garante linha única e expõe apenas `field`
 *   dos details — qualquer outra chave fica fora do texto enviado ao cliente.
 */

/** Enum fechado de códigos (data-model §6). Adicionar um código aqui é mudança pública documentada. */
export const ERROR_CODES = [
  'INVALID_INPUT',
  'SCHEMA_ERROR',
  'EXECUTION_ERROR',
  'REGISTRATION_CONFLICT',
] as const;

export type StructuredErrorCode = (typeof ERROR_CODES)[number];

/** Erro estruturado propagado ao cliente MCP — sem internals do processo. */
export interface StructuredError {
  code: StructuredErrorCode;
  message: string;
  /** Apenas informação segura para o cliente (ex.: nome do campo inválido). */
  details?: Record<string, unknown>;
}

function assertErrorCode(code: unknown): asserts code is StructuredErrorCode {
  if (!ERROR_CODES.includes(code as StructuredErrorCode)) {
    // Erro de desenvolvedor no servidor (nunca chega ao cliente — ver regra 3 do contrato).
    throw new Error(`Código de erro desconhecido em createStructuredError: ${String(code)}`);
  }
}

/** Cria um StructuredError validado contra o enum fechado. */
export function createStructuredError(
  code: StructuredErrorCode,
  message: string,
  details?: Record<string, unknown>
): StructuredError {
  assertErrorCode(code);
  const err: StructuredError = { code, message };
  if (details !== undefined) err.details = details;
  return Object.freeze(err);
}

/** Colapsa quebras de linha internas — o output visível é sempre uma única linha. */
function oneLine(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').trim();
}

/**
 * Formata para o envelope canônico `[graphql-schema-to-mcp] <CODE>: <mensagem> | field=<campo>`.
 * Regra de segurança: somente `details.field` (quando string) é exposto do objeto details.
 */
export function formatStructuredError(err: StructuredError): string {
  assertErrorCode(err.code);
  const base = `[graphql-schema-to-mcp] ${err.code}: ${oneLine(err.message)}`;
  const field = err.details?.field;
  if (typeof field === 'string' && field.length > 0) {
    return `${base} | field=${oneLine(field)}`;
  }
  return base;
}
