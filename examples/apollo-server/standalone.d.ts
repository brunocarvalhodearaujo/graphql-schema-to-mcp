/**
 * Declaração de tipos para o subcaminho `@apollo/server/standalone`.
 *
 * O pacote é ESM-only e expõe o subcaminho via `exports`, enquanto o tsconfig do repositório
 * usa resolução node10 (`module: commonjs`) — o TypeScript não resolve o subcaminho por conta
 * própria. Em runtime, o Node 24+ executa `require(esm)` nativamente (verificado nesta máquina:
 * `require('@apollo/server/standalone')` funciona sem flags). Este shim devolve apenas a
 * tipagem em tempo de compilação; nenhuma implementação é definida aqui.
 */

declare module '@apollo/server/standalone' {
  import type { ListenOptions } from 'net';
  import type { ApolloServer } from '@apollo/server';

  export interface StartStandaloneServerOptions<TContext> {
    listen?: ListenOptions | number;
    context?: (args: { req: unknown; res: unknown }) => TContext | Promise<TContext>;
  }

  export function startStandaloneServer<TContext extends Record<string, unknown>>(
    server: ApolloServer<TContext>,
    options?: StartStandaloneServerOptions<TContext>
  ): Promise<{ url: string }>;
}