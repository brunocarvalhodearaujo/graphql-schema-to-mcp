/**
 * Tipos e validação das opções do plugin Apollo (Fase 2 — tasks T004/T005).
 * Fonte de verdade: contracts/apollo-plugin.md ("Assinatura") e data-model.md § 1
 * (`ApolloMcpPluginOptions.port` / `.serverName` / `.serverVersion`).
 *
 * Estritamente estrutural (research D2): este módulo NÃO importa `@apollo/server` —
 * em nenhum formato, nem valor nem tipo. Os tipos locais descrevem a forma que o
 * Apollo Server espera do plugin sem acoplar o pacote ao grafo de dependências dele.
 *
 * Erros: uso programático incorreto (option com tipo/faixa inválida) lança erro no
 * envelope canônico existente de `src/errors.ts` (code SCHEMA_ERROR, reutilizado —
 * nenhum novo code é adicionado ao enum fechado; research D5). O padrão de
 * lançamento síncrono espelha `schema-to-mcp.ts`.
 */

import { readFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import path from 'node:path';
import { createStructuredError, formatStructuredError } from '../errors';

/**
 * Versão do pacote lida de package.json — default de `serverVersion` (data-model § 1).
 * A raiz do repositório nem sempre está a profundidade esperada a partir deste módulo:
 * jest/carregamento direto ⇒ src/apollo, build principal ⇒ dist/apollo, exemplos ⇒
 * dist-examples/src/apollo. Por isso subimos a árvore com limite fixo até o primeiro
 * package.json legível com campo `version` (o salto fixo '../..' só funcionava nos dois
 * primeiros layouts — regressão corrigida aqui).
 */
function readPackageVersion(): string {
  const MAX_DEPTH = 6;
  let dir: string = __dirname;
  for (let depth = 0; depth < MAX_DEPTH; depth++) {
    try {
      const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as {
        version?: unknown;
      };
      if (typeof pkg.version === 'string') return pkg.version;
    } catch {
      // Sem package.json legível nesta pasta: segue para o diretório acima.
    }
    dir = path.dirname(dir);
  }
  throw new Error(
    `Could not locate a package.json with a "version" field within ${MAX_DEPTH} directories above "${__dirname}"`
  );
}

const PACKAGE_VERSION: string = readPackageVersion();

/** Porta padrão do listener MCP dedicado (data-model § 1). Sem variável de ambiente. */
export const DEFAULT_MCP_PORT = 3001;

/** Nome padrão reportado pelo McpServer interno (data-model § 1). */
export const DEFAULT_SERVER_NAME = 'graphql-schema-to-mcp';

/**
 * Fábrica de contexto por requisição (005 — data-model.md § 1 `ApolloMcpContextFactory`,
 * contracts/plugin-context.md "Superfície pública"). Recebe o objeto HTTP **bruto** recebido
 * pelo listener no endpoint `/mcp` (decisão Q2=A / research D3 — o segundo parâmetro do Express
 * não é repassado) e devolve um valor de contexto arbitrário, síncrono ou Promise (research D6).
 * O retorno pode conter segredos (tokens): nunca é logado nem exposto ao cliente (research D5).
 */
export interface ApolloMcpContextFactory {
  (request: IncomingMessage): unknown | Promise<unknown>;
}

/** Opções mínimas e todas opcionais da fábrica do plugin (contracts "Assinatura"). */
export interface ApolloMcpPluginOptions {
  /** Porta do listener HTTP dedicado que serve /mcp (inteiro > 0 e ≤ 65535). Default: 3001. */
  port?: number;
  /** Nome reportado pelo McpServer interno (string não vazia). Default: 'graphql-schema-to-mcp'. */
  serverName?: string;
  /** Versão reportada pelo McpServer interno (string não vazia). Default: versão do pacote. */
  serverVersion?: string;
  /**
   * Factory opcional de contexto por requisição (005 — data-model.md § 2, contracts G-C1..G-C7).
   * Quando presente, é computada uma vez por requisição HTTP aceita em POST /mcp e o resultado
   * vira o contexto GraphQL daquela troca. Omissão = recurso desligado (retrocompatibilidade,
   * G-C3). Validação de tipo (não-função ⇒ SCHEMA_ERROR) acontece na US3/T010 deste plano.
   */
  context?: ApolloMcpContextFactory;
}

/** Options já resolvidas (defaults aplicados) — consumidas pelo listener/plugin. */
export interface ResolvedApolloMcpOptions {
  port: number;
  serverName: string;
  serverVersion: string;
  /** Referência à factory validada ou `undefined` (005 — data-model.md § 3). Chamada exclusivamente no caminho de requisição. */
  context: ApolloMcpContextFactory | undefined;
}

/** Cria o erro estruturado canônico para uma option inválida, apontando o campo. */
function optionError(field: string, message: string): Error {
  return new Error(
    formatStructuredError(createStructuredError('SCHEMA_ERROR', message, { field }))
  );
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

/**
 * Valida as opções e devolve a forma resolvida (defaults aplicados).
 * Lançamento síncrono no envelope canônico para qualquer valor fora das restrições
 * de data-model § 1 — nenhuma option carrega credenciais ou segredos.
 */
export function validateApolloMcpOptions(
  options?: ApolloMcpPluginOptions | null
): ResolvedApolloMcpOptions {
  if (options !== undefined && options !== null) {
    if (typeof options !== 'object' || Array.isArray(options)) {
      throw optionError('options', 'opções do plugin devem ser um objeto simples ou undefined');
    }
  }

  const raw = options ?? {};

  let port: number;
  if (raw.port !== undefined) {
    if (typeof raw.port !== 'number' || !Number.isInteger(raw.port)) {
      throw optionError('port', 'port deve ser um número inteiro');
    }
    if (raw.port < 1 || raw.port > 65535) {
      throw optionError('port', 'port deve estar na faixa de 1 a 65535');
    }
    port = raw.port;
  } else {
    port = DEFAULT_MCP_PORT;
  }

  let serverName: string;
  if (raw.serverName !== undefined) {
    if (!isNonEmptyString(raw.serverName)) {
      throw optionError('serverName', 'serverName deve ser uma string não vazia');
    }
    serverName = raw.serverName;
  } else {
    serverName = DEFAULT_SERVER_NAME;
  }

  let serverVersion: string;
  if (raw.serverVersion !== undefined) {
    if (!isNonEmptyString(raw.serverVersion)) {
      throw optionError('serverVersion', 'serverVersion deve ser uma string não vazia');
    }
    serverVersion = raw.serverVersion;
  } else {
    serverVersion = PACKAGE_VERSION;
  }

  // 005 US3/T010 — data-model.md § 2 (restrição canônica) e contracts/plugin-context.md G-C4:
  // `context` presente deve ser uma função; qualquer outro valor é rejeitado SÍNCRONAMENTE no
  // envelope canônico apontando o campo (FR-004/SC-003), reutilizando `optionError` — nenhum
  // code novo em ERROR_CODES (research D5). A referência validada viaja congelada para o
  // listener; a factory só é invocada no caminho de requisição (data-model.md § 3).
  if (raw.context !== undefined && typeof raw.context !== 'function') {
    throw optionError('context', 'context deve ser uma função que devolve o contexto da requisição');
  }

  const context = raw.context;

  return Object.freeze({ port, serverName, serverVersion, context });
}
