/**
 * Fábrica do plugin Apollo — contrato 006-external-httpserver (tasks T003/T004; US1 em T005/T006).
 * Fonte de verdade: contracts/external-httpserver-plugin.md ("Assinatura", G1–G5), data-model.md
 * § 1–§ 2 e research D1/D5/D6.
 *
 * Tipagem via pacote (research D2 REVISED — decisão do mantenedor, commit 007d3a0): este arquivo
 * importa `@apollo/server` EXCLUSIVAMENTE como tipos (`import { type ApolloServerPlugin }`), o
 * TypeScript apaga em runtime — nenhuma dependência de valor no bundle published. A forma pública
 * é `ApolloServerPlugin`: `serverWillStart(service)` devolve listeners com `drainServer()` /
 * `serverWillStop()` (tipos reais do `@apollo/server` 6.x instalados como devDep). O guard estático
 * em optin.spec.ts mantém o resto de src/ livre do pacote e pinna esta exceção.
 *
 * G1 — opt-in total: chamar a fábrica sem registrar não toca NENHUM servidor nem cria listener;
 * todo efeito colateral começa somente em `serverWillStart` (validação de options é síncrona e
 * lança o envelope canônico existente antes de qualquer efeito — research D5). O servidor já foi
 * criado pelo chamador: a fábrica valida `httpServer instanceof http.Server` na chamada, retém a
 * referência validada na closure (data-model § 1) e repassa ao módulo de anexação — nunca vincula
 * nem fecha o servidor do chamador (FR-005; data-model § 5 invariante 1).
 */

import { type ApolloServerPlugin } from '@apollo/server'
import { GraphQLSchema } from 'graphql'
import { createStructuredError, formatStructuredError } from '../errors'
import { createMcpAttach, type McpHttpAttach } from './listener'
import { validateApolloMcpOptions, type ApolloMcpPluginOptions } from './options'

/** Forma pública do plugin (contracts "Assinatura") — tipos do pacote, somente em tempo de compilação. */
export type ApolloServerPluginLike = ApolloServerPlugin

function schemaConfigError (message: string): Error {
  return new Error(formatStructuredError(createStructuredError('SCHEMA_ERROR', message)))
}

/**
 * Fábrica opt-in da integração Apollo (FR-001). `httpServer` é a opção OBRIGATÓRIA e tipada via
 * node:http (data-model § 1): valida-se de forma síncrona no momento da chamada — uso
 * programático incorreto (incluindo o campo removido `port`, rejeitado com mensagem de migração)
 * falha cedo, sem efeitos colaterais, com o envelope canônico único do projeto (SC-003).
 */
export function apolloMcpPlugin (options?: ApolloMcpPluginOptions): ApolloServerPluginLike {
  const resolved = validateApolloMcpOptions(options)

  // A referência validada ao servidor fica na closure da fábrica (data-model § 1 — não viaja nas
  // options resolvidas). O chamador é dono do ciclo de vida: nada aqui vincula ou fecha o servidor.
  const httpServer = (options as ApolloMcpPluginOptions).httpServer

  return {
    async serverWillStart (service) {
      const schema = service?.schema
      if (!(schema instanceof GraphQLSchema)) {
        throw schemaConfigError('schema GraphQL inválido recebido do Apollo Server')
      }

      // Anexação (D1): captura+remoção de listeners 'request' → dispatcher único que roteia
      // /mcp e repassa o resto em ordem original. O registro no WeakMap acontece ANTES de qualquer
      // outro efeito; a rejeição da segunda anexação no mesmo servidor é coberta na US1/T006.
      const attach: McpHttpAttach = createMcpAttach(resolved, schema)
      attach.attach(httpServer)

      // Mensagem de startup sem porta fabricada — o modo externo não tem porta própria (FR-002).
      service.logger.info('[apollo-mcp] endpoint MCP ativo em POST /mcp no http.Server do chamador (stateless)')

      // G4: cada fábrica tem ciclo isolado; handlers idempotentes delegam ao anexo. A forma
      // `{ drainServer, serverWillStop }` permanece estável para o GraphQLServerListener v6.
      return {
        drainServer: async () => await attach.drain(),
        serverWillStop: async () => await attach.stop()
      }
    }
  }
}
