/**
 * História: quickstart via stdio — lado servidor.
 *
 * O menor servidor MCP possível com esta biblioteca: construir o schema GraphQL de
 * demonstração, criar um `McpServer` e chamar `schemaToMcp()` UMA vez. Cada campo de
 * Query/Mutation vira automaticamente uma tool MCP com nome kebab-case determinístico
 * (ex.: `createTodo` → `create-todo`) e entrada validada por JSON Schema derivado dos
 * tipos GraphQL. Nenhuma declaração manual de tools é necessária.
 *
 * Executar via `npm run example:stdio` (o client da história sobe este servidor).
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { schemaToMcp } from '../../src'
import { buildDemoSchema } from '../shared/demo-schema'

async function main(): Promise<void> {
  const schema = buildDemoSchema();
  const mcpServer = new McpServer({ name: 'graphql-schema-to-mcp-quickstart', version: '1.0.0' });

  // A única linha "de negócio": tudo o que o schema expõe vira tools MCP no servidor.
  schemaToMcp({ schema, mcpServer });

  await mcpServer.connect(new StdioServerTransport());
}

// Erros devem ir para stderr — stdout é o canal do protocolo stdio (nunca usar console.log aqui).
main().catch((error: unknown) => {
  process.stderr.write(`[quickstart-stdio] falha ao iniciar servidor: ${String(error)}\n`);
  process.exitCode = 1;
});
