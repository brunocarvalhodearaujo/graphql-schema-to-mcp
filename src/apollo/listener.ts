/**
 * Módulo de anexação MCP sobre um http.Server externo (feature 006 — tasks T004+; US3/T010).
 * Fonte de verdade: contracts/external-httpserver-plugin.md, data-model.md § 2–§ 5 e research
 * D1/D2/D3/D4/D6.
 *
 * O servidor dedicado de `port` deixou de existir (FR-006): o endpoint `/mcp` é servido no
 * `http.Server` fornecido pelo chamador, via um dispatcher ÚNICO instalado em `'request'` que
 * (D1) captura e remove os listeners existentes, roteia o pathname exatamente `/mcp` para o
 * handler MCP extraído e repassa as demais requisições aos listeners capturados em ordem
 * original (FR-003/SC-002 pass-through integral). Cada instância anexada fica registrada num
 * WeakMap module-scoped (D2) — a rejeição da segunda anexação é coberta na US1/T006.
 *
 * O corpo do handler por requisição é o MESMO desde a feature 004, extraído e reutilizado sem
 * alteração de comportamento (research D6): guardas de pathname/método → corpo JSON com
 * envelope INVALID_INPUT → factory de contexto 005 → transporte stateless novo por request →
 * `schemaToMcp` → conexão. Nenhum segredo é logado (constituição). O ciclo de vida do servidor
 * pertence ao chamador: este módulo jamais chama listen()/close() em servidor recebido por fora
 * (data-model § 5 invariante 1) — drain gracioso com contador `inFlight` e máquina de estados
 * entram na US3/T010.
 */

import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { McpServer } from '@modelcontextprotocol/server';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import type { GraphQLSchema } from 'graphql';
import { schemaToMcp } from '../schema-to-mcp';
import { createStructuredError, formatStructuredError } from '../errors';
import type { ResolvedApolloMcpOptions } from './options';

/** Caminho único do endpoint MCP (contracts G6 — mudança nisso é MAJOR). */
export const MCP_ENDPOINT_PATH = '/mcp';

/** Prefixo do envelope canônico usado para decidir o que pode ser exposto ao cliente. */
const CANONICAL_PREFIX = '[graphql-schema-to-mcp]';

/**
 * Registro de anexo por servidor (data-model.md § 2). `listeners` são os listeners originais
 * de `'request'` capturados na anexação, EM ORDEM — replay fiel do pass-through (FR-003).
 * Não são restaurados no stop (D4 — a fragilidade justifica; o dispatcher permanece instalado).
 */
export interface AttachRecord {
  listeners: Array<http.RequestListener>;
}

/**
 * WeakMap module-scoped: identidade do servidor → registro de anexo (D2). Não impede GC do
 * servidor do chamador; compara por identidade de objeto. A DUPLICATA é detectada em
 * `serverWillStart` pela fábrica (US1/T006) — aqui apenas se registra a instância que anexou,
 * ANTES de qualquer outro efeito da anexação.
 */
const attachedServers = new WeakMap<http.Server, AttachRecord>();

/** Envelope canônico como texto visível ao cliente (regra de segurança do contrato). */
function canonicalMessage(code: 'INVALID_INPUT' | 'EXECUTION_ERROR', message: string): string {
  return formatStructuredError(createStructuredError(code, message));
}

/** Responde um erro JSON-RPC em uma única linha estruturada, se os cabeçalhos ainda não foram enviados. */
function sendJsonRpcError(res: ServerResponse, status: number, visibleMessage: string): void {
  if (res.headersSent) return;
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(
    JSON.stringify({
      jsonrpc: '2.0',
      error: { code: -32603, message: visibleMessage },
    })
  );
}

/** Lê o corpo da requisição como Buffer único (vazio ⇒ `undefined`, sem sessão). */
async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/**
 * Extrai o handler por requisição MCP EXATAMENTE como na feature 004 (research D6 — reutilização
 * integral, nenhuma regra nova): guardas de pathname/método → corpo JSON → factory de contexto
 * 005 computada UMA vez por requisição aceita → transporte NodeStreamableHTTPServerTransport novo
 * por request (`sessionIdGenerator: undefined`, `enableJsonResponse: true`) fechado no `close` →
 * McpServer populado via `schemaToMcp({ schema, mcpServer, contextValue })` → conexão →
 * `transport.handleRequest`. Erros seguem o envelope canônico (G5 — internals nunca vazam).
 */
export function createMcpRequestHandler(
  options: ResolvedApolloMcpOptions,
  schema: GraphQLSchema
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async function handleMcpRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const pathname = (req.url ?? '/').split('?')[0];

    if (pathname !== MCP_ENDPOINT_PATH) {
      // Caminho desconhecido: não existe endpoint MCP além de /mcp (G6).
      res.writeHead(404);
      res.end();
      return;
    }

    if (req.method === 'GET' || req.method === 'DELETE') {
      // Stateless: sem sessão não há stream SSE — 405 conforme o transporte de referência.
      res.writeHead(405);
      res.end();
      return;
    }

    if (req.method !== 'POST') {
      res.writeHead(405);
      res.end();
      return;
    }

    try {
      const body = await readBody(req);

      // JSON malformado nunca chega ao transporte: erro estruturado canônico direto (SC-004).
      let parsedBody: unknown;
      if (body.length > 0) {
        try {
          parsedBody = JSON.parse(body.toString('utf8'));
        } catch {
          sendJsonRpcError(
            res,
            400,
            canonicalMessage('INVALID_INPUT', 'corpo da requisição MCP não é um JSON válido')
          );
          return;
        }
      }

      // Feature 005 (research D2/D6): a factory de contexto — quando declarada — é computada
      // UMA vez por requisição HTTP aceita em POST /mcp, após os guardas de rota/método e a
      // validação do corpo, e ANTES da criação do transporte/McpServer da troca. O resultado
      // (aguardado: cobre valor síncrono e Promise) fica na closure deste request e viaja para os
      // resolvers através do schemaToMcp existente: isolamento estrutural entre requisições
      // concorrentes (G-C2) e zero recomputação por operação/artefato (G-C1). Omissão ⇒ undefined.
      let contextValue: unknown;
      if (options.context) {
        try {
          contextValue = await options.context(req);
        } catch {
          // G-C5/FR-005: a falha da factory — sync ou async, qualquer conteúdo que ela carregue
          // (tokens são o caso de uso típico) — nunca chega ao cliente nem aos logs. O envelope
          // canônico abaixo usa mensagem FIXA e determinística; como começa com o prefixo canônico,
          // o catch externo o repassa verbatim sem qualquer internals adicionais.
          throw new Error(canonicalMessage('EXECUTION_ERROR', 'falha ao computar o contexto da requisição MCP'));
        }
      }

      // Padrão stateless por request (research D4): transporte e servidor MCP novos aqui,
      // fechados quando a resposta termina — nenhum estado entre requests.
      const transport = new NodeStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });

      res.on('close', () => {
        void transport.close();
      });

      const mcpServer = new McpServer({
        name: options.serverName,
        version: options.serverVersion,
      });
      // Reutilização integral do mapeamento (G2): nenhuma regra própria de schema→MCP.
      schemaToMcp({ schema, mcpServer, contextValue });

      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, parsedBody);
    } catch (error) {
      // G5: só texto canônico (ou mensagem genérica) chega ao cliente — internals nunca vazam.
      const raw = error instanceof Error ? error.message : String(error);
      const visibleMessage = raw.startsWith(CANONICAL_PREFIX)
        ? raw
        : canonicalMessage('EXECUTION_ERROR', 'falha interna ao processar a requisição MCP');
      console.error('[apollo-mcp] falha ao processar request MCP:', visibleMessage);
      sendJsonRpcError(res, 500, visibleMessage);
    }
  };
}

/** Anexo MCP instalado em UM servidor externo (superfície consumida pela fábrica em plugin.ts). */
export interface McpHttpAttach {
  /**
   * Instala o dispatcher único no `httpServer` do chamador: captura e remove os listeners
   * atuais de `'request'`, roteia `/mcp` para o handler MCP e repassa as demais requisições aos
   * listeners capturados em ordem original (D1). Registra a instância no WeakMap ANTES de qualquer
   * outro efeito (data-model § 2; contracts G-E3 parcialmente — duplicatas são rejeitadas na US1/T006).
   * Nunca vincula nem fecha o servidor do chamador (data-model § 5 invariante 1).
   */
  attach(server: http.Server): void;
  /** Encerramento gracioso do endpoint. Semântica completa (contador `inFlight` + recusa de novas POSTs) na US3/T010 — D3. */
  drain(): Promise<void>;
  /** Fim do ciclo da instância. Idempotente; remove o registro do WeakMap ao concluir (D2/D4). Semântica completa na US3/T010. */
  stop(): Promise<void>;
}

/**
 * Cria o anexo MCP para UM schema (capturado no `serverWillStart` do Apollo). A instalação do
 * dispatcher acontece exclusivamente em `attach(server)` — nada toca o servidor antes disso
 * (G1: chamadas da fábrica sem registro não têm efeito colateral algum).
 */
export function createMcpAttach(
  options: ResolvedApolloMcpOptions,
  schema: GraphQLSchema
): McpHttpAttach {
  const handleMcpRequest = createMcpRequestHandler(options, schema);

  // Referências ligadas na primeira chamada de attach() (o servidor só é conhecido ali).
  let serverRef: http.Server | undefined;
  let capturedListeners: Array<http.RequestListener> = [];
  let attached = false;

  /**
   * Dispatcher único do servidor anexado (D1): pathname exatamente `/mcp` ⇒ handler MCP; demais
   * requisições ⇒ replay ORDENADO dos listeners capturados na anexação (`listener.call(server, …)`
   * preserva o `this` esperado pelos listeners nativos do Node). Sem listener capturado, a
   * requisição cai no vácuo exatamente como o Node puro faria antes da anexação (data-model § 5
   * invariante 2) — nenhuma supressão silenciosa.
   */
  function dispatcher(req: IncomingMessage, res: ServerResponse): void {
    const pathname = (req.url ?? '/').split('?')[0];
    if (pathname === MCP_ENDPOINT_PATH) {
      void handleMcpRequest(req, res);
      return;
    }
    for (const listener of capturedListeners) {
      listener.call(serverRef, req, res);
    }
  }

  function attach(server: http.Server): void {
    if (attached) return; // idempotência defensiva por servidor; duplicatas cross-instância são rejeitadas na fábrica (T006)
    serverRef = server;

    // Captura ANTES de instalar qualquer coisa e instala o dispatcher único no lugar dos
    // listeners existentes (D1): evita ERR_STREAM_ALREADY_WRITTEN entre listeners concorrentes.
    capturedListeners = server.listeners('request') as Array<http.RequestListener>;
    for (const listener of capturedListeners) {
      server.removeListener('request', listener);
    }
    server.on('request', dispatcher);

    // Registro no WeakMap ANTES de qualquer outro efeito da anexação (D2; data-model § 2).
    attachedServers.set(server, { listeners: capturedListeners });
    attached = true;
  }

  return Object.freeze({
    attach,
    drain: async () => {
      // US3/T010: contador `inFlight` + recusa canônica de novas POSTs durante o encerramento
      // (D3). Nesta incrementação o servidor do chamador permanece INTACTO — o que jamais aqui é
      // fechar/consumir conexões alheias.
    },
    stop: async () => {
      // US3/T010: máquina de estados `active → closing → stopped` e remoção do registro no
      // WeakMap ao concluir (D2/D4), mantendo handlers idempotentes. O dispatcher permanece
      // instalado por design (D4) — o chamador continua dono do servidor em todos os momentos.
    },
  });
}

/**
 * Consulta registrada de anexações do servidor (uso interno dos testes/migrções da feature).
 * Retorna `undefined` para servidores nunca anexados; compara por identidade (WeakMap, D2).
 */
export function getAttachRecord(server: http.Server): AttachRecord | undefined {
  return attachedServers.get(server);
}