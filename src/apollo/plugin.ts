/**
 * Fábrica do plugin Apollo (T008 — US1/US2).
 * Fonte de verdade: contracts/apollo-plugin.md ("Assinatura", G1–G5), data-model.md § 2 e
 * research D1/D5/D6.
 *
 * Estritamente estrutural (research D2): este arquivo NÃO importa `@apollo/server` — em nenhum
 * formato, nem valor nem tipo. O objeto retornado é compatível com a forma que o Apollo Server
 * espera de um plugin (`serverWillStart(service)` → handlers de shutdown), verificada contra os
 * tipos reais do `@apollo/server` 6.x instalados como devDep (GraphQLServerListener).
 *
 * G1 — opt-in total: chamar a fábrica sem registrar não abre porta nem cria listener; todo
 * efeito colateral começa somente em `serverWillStart`. Validação de options é síncrona e lança o
 * envelope canônico existente (research D5); schema inválido recebido do serviço rejeita a
 * promise de `serverWillStart`, abortando o startup do Apollo com diagnóstico não-opaco.
 */

import { GraphQLSchema } from 'graphql';
import { createStructuredError, formatStructuredError } from '../errors';
import { createMcpListener, type McpHttpListener } from './listener';
import {
  validateApolloMcpOptions,
  type ApolloMcpPluginOptions,
} from './options';

/** Forma estrutural de plugin do Apollo (contracts "Assinatura") — sem dependência do pacote. */
export interface ApolloServerPluginLike {
  serverWillStart(service: { schema: GraphQLSchema }): Promise<{
    drainServer(): Promise<void>;
    serverWillStop(): Promise<void>;
  }>;
}

/** Handlers de shutdown devolvidos ao Apollo no startup (data-model § 2). */
type ShutdownHandlers = {
  drainServer(): Promise<void>;
  serverWillStop(): Promise<void>;
};

function schemaConfigError(message: string): Error {
  return new Error(formatStructuredError(createStructuredError('SCHEMA_ERROR', message)));
}

/** Converte falha de bind (ex.: porta em uso) em diagnóstico canônico e compreensível (FR-004). */
function listenError(error: unknown, port: number): Error {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : undefined;
  const detail = code ? `código Node: ${code}` : 'falha ao vincular a porta';
  return schemaConfigError(
    `falha ao abrir o listener MCP na porta ${port} — ${detail}; verifique se outra instância já usa a porta`
  );
}

/**
 * Fábrica opt-in da integração Apollo (FR-001). Opções mínimas e todas opcionais
 * (data-model § 1); valida-as de forma síncrona no momento da chamada — uso programático
 * incorreto falha cedo, com o envelope canônico único do projeto.
 */
export function apolloMcpPlugin(options?: ApolloMcpPluginOptions): ApolloServerPluginLike {
  const resolved = validateApolloMcpOptions(options);

  return {
    async serverWillStart(service: { schema: GraphQLSchema }): Promise<ShutdownHandlers> {
      const schema = service?.schema;
      if (!(schema instanceof GraphQLSchema)) {
        throw schemaConfigError('schema GraphQL inválido recebido do Apollo Server');
      }

      const listener: McpHttpListener = createMcpListener(resolved, schema);

      try {
        await listener.listen();
      } catch (error) {
        // Startup não-opaco ao mantenedor: diagnóstico canônico em vez de erro cru do Node.
        throw listenError(error, resolved.port);
      }

      console.log(
        `[apollo-mcp] listener MCP ativo em http://127.0.0.1:${resolved.port}/mcp (stateless)`
      );

      // G4: cada fábrica tem ciclo isolado; handlers idempotentes delegam ao listener.
      return {
        drainServer: () => listener.drain(),
        serverWillStop: () => listener.stop(),
      };
    },
  };
}
