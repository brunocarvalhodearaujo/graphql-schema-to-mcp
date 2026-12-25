/**
 * Tipos e validação das opções do plugin Apollo — contrato 006-external-httpserver.
 * Fonte de verdade: contracts/external-httpserver-plugin.md ("Assinatura") e data-model.md § 1
 * (`ApolloMcpPluginOptions.httpServer` OBRIGATÓRIO; remoção de `port`/`DEFAULT_MCP_PORT`;
 * `ResolvedApolloMcpOptions` adensado).
 *
 * Tipagem exclusivamente estrutural via `node:http` (research D2 REVISED — commit 007d3a0):
 * este módulo continua LIVRE de `@apollo/server`; só `src/apollo/plugin.ts` usa o pacote, e
 * apenas como tipos. A referência validada ao `http.Server` NÃO viaja nas options resolvidas
 * (data-model.md § 1) — é retida pela closure da fábrica em `plugin.ts`.
 *
 * Erros: uso programático incorreto lança no envelope canônico de `src/errors.ts` (code
 * SCHEMA_ERROR reutilizado — nenhum code novo no enum fechado; research D5), com lançamento
 * síncrono na chamada da fábrica antes de qualquer efeito colateral (FR-007/SC-003).
 */

import http from 'node:http';
import { readFileSync } from 'node:fs';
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

/** Nome padrão reportado pelo McpServer interno (data-model § 1). */
export const DEFAULT_SERVER_NAME = 'graphql-schema-to-mcp';

/**
 * Fábrica de contexto por requisição (005 — data-model.md § 1 `ApolloMcpContextFactory`,
 * contracts/plugin-context.md "Superfície pública"). Recebe o objeto HTTP **bruto** recebido
 * pelo endpoint `/mcp` (decisão Q2=A / research D3) e devolve um valor de contexto arbitrário,
 * síncrono ou Promise (research D6). O retorno pode conter segredos (tokens): nunca é logado
 * nem exposto ao cliente.
 */
export interface ApolloMcpContextFactory {
  (request: http.IncomingMessage): unknown | Promise<unknown>;
}

/** Opções da fábrica do plugin (contracts/external-httpserver-plugin.md "Assinatura"). */
export interface ApolloMcpPluginOptions {
  /**
   * Servidor HTTP já criado pelo chamador sobre o qual o endpoint `/mcp` é servido (FR-001,
   * OBRIGATÓRIO). Validado na fábrica (`instanceof http.Server`); o plugin nunca vincula nem
   * fecha este servidor — esses papéis pertencem ao chamador (FR-005/US3).
   */
  httpServer: http.Server;
  /** Nome reportado pelo McpServer interno (string não vazia). Default: 'graphql-schema-to-mcp'. */
  serverName?: string;
  /** Versão reportada pelo McpServer interno (string não vazia). Default: versão do pacote. */
  serverVersion?: string;
  /** Factory opcional de contexto por requisição computada uma vez no caminho POST /mcp aceito (005 — G-C3). */
  context?: ApolloMcpContextFactory;
}

/**
 * Options já resolvidas (defaults aplicados) e CONGELADAS — snapshot adensado conforme
 * data-model.md § 1: apenas os três campos acima, SEM `port` (removido, FR-006/Q1=opção C) e
 * SEM o `httpServer` (a referência validada viaja pela closure da fábrica, não por aqui).
 */
export interface ResolvedApolloMcpOptions {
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
 * Valida as opções e devolve a forma resolvida congelada (defaults aplicados), na ordem
 * determinística de research D5:
 *   (a) forma do objeto → (b) rejeição explícita de `port` presente (campo removido; mensagem
 *   de migração, nenhum fallback que abra porta) → (c) `httpServer` obrigatório e instância de
 *   `http.Server` → (d) validações existentes de serverName/serverVersion/context.
 * Lançamento síncrono no envelope canônico — nenhuma option carrega credenciais ou segredos.
 */
export function validateApolloMcpOptions(
  options?: ApolloMcpPluginOptions | null
): ResolvedApolloMcpOptions {
  if (options !== undefined && options !== null) {
    if (typeof options !== 'object' || Array.isArray(options)) {
      throw optionError('options', 'opções do plugin devem ser um objeto simples ou undefined');
    }
  }

  // Vista estrutural: os campos lidos abaixo podem vir de JS sem tipos (`as never`), então o
  // acesso é feito via propriedades opcionais — inclusive `port`, que NÃO faz mais parte da
  // superfície tipada mas precisa ser rejeitado deterministicamente quando presente (D5(b)).
  const raw = (options ?? {}) as Partial<ApolloMcpPluginOptions> & { port?: unknown };

  // D5(b) — remoção determinística de `port` (FR-006, Q1=opção C): qualquer valor distinto de
  // undefined dispara a rejeição ANTES das demais checagens, com mensagem de migração acionável.
  // Presença literal da chave com valor undefined conta como AUSENTE (fronteira testada em T002).
  if (raw.port !== undefined) {
    throw optionError(
      'port',
      "o campo port foi removido; use a opção obrigatória httpServer com um servidor node:http já criado (nenhum fallback abre porta)"
    );
  }

  // D5(c) — `httpServer` obrigatório e tipado via node:http. Sem ele não existe modo de serviço
  // implícito: null/undefined/objeto vazio caem aqui com o mesmo diagnóstico canônico.
  const httpServer = raw.httpServer;
  if (!(httpServer instanceof http.Server)) {
    throw optionError('httpServer', 'a opção obrigatória httpServer deve ser um servidor node:http (http.Server) já criado pelo chamador');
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
  // code novo em ERROR_CODES (research D5). A referência validada viaja congelada para a fábrica;
  // a factory só é invocada no caminho de requisição (data-model.md § 3).
  if (raw.context !== undefined && typeof raw.context !== 'function') {
    throw optionError('context', 'context deve ser uma função que devolve o contexto da requisição');
  }

  const context = raw.context;

  return Object.freeze({ serverName, serverVersion, context });
}