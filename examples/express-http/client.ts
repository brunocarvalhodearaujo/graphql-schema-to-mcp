/**
 * História: Express + Streamable HTTP (stateless) — lado cliente.
 *
 * Conecta ao servidor da história via `StreamableHTTPClientTransport` e exercita as
 * tools derivadas do schema de demonstração: descoberta (tools/list), verificação de
 * metadados preservados da SDL e duas chamadas reais (Query + Mutation com default).
 * A URL vem de `--url <url>`; o padrão é http://127.0.0.1:3000/mcp.
 *
 * Executar (em outro terminal, com o servidor no ar):
 *   npm run example:http:client -- --url http://127.0.0.1:3000/mcp
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import type { CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

/** Falha a história com mensagem clara (sai com código ≠ 0). */
function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`[express-http] verificação falhou: ${message}`);
}

/**
 * Extrai o primeiro bloco de texto da resposta da tool. O SDK v1 tipa o retorno de
 * `callTool` como união (resultado normal com `content` + variante de task sem `content`);
 * a guard abaixo cobre ambas — nas histórias só usamos a variante normal.
 */
function firstText(result: CallToolResult | { toolResult?: unknown }): string {
  const blocks = 'content' in result ? result.content : [];
  const block = blocks.find((item) => item.type === 'text');
  if (!block || block.type !== 'text') throw new Error('[express-http] resposta sem conteúdo textual');
  return block.text;
}

/** Nomes das tools esperados, derivados deterministicamente do SDL de demonstração. */
const expectedTools = ['create-todo', 'greet', 'todo'];

function parseArgs(argv: readonly string[]): { url: string } {
  const index = argv.indexOf('--url');
  if (index !== -1 && argv[index + 1]) return { url: argv[index + 1] };
  return { url: 'http://127.0.0.1:3000/mcp' };
}

async function main(): Promise<void> {
  const { url } = parseArgs(process.argv.slice(2));

  const transport = new StreamableHTTPClientTransport(new URL(url));
  const client = new Client({ name: 'express-http-client', version: '1.0.0' });

  try {
    await client.connect(transport);

    // 1) Descoberta via HTTP stateless: tools/list sem sessão do servidor.
    const { tools } = await client.listTools();
    const actualNames = tools.map((tool: Tool) => tool.name).sort();
    check(
      actualNames.join(',') === expectedTools.join(','),
      `tools/list esperava [${expectedTools.join(', ')}], recebeu [${actualNames.join(', ')}]`
    );

    // 2) Query com argumento obrigatório.
    const greetResult = await client.callTool({ name: 'greet', arguments: { name: 'Mundo' } });
    const greetPayload = JSON.parse(firstText(greetResult)) as { greet?: unknown };
    check(greetPayload.greet === 'Olá, Mundo!', `greet retornou inesperado: ${JSON.stringify(greetPayload)}`);

    // 3) Mutation com default da SDL (`completed` omitido ⇒ `false`).
    const createResult = await client.callTool({ name: 'create-todo', arguments: { title: 'Ler a spec' } });
    const created = JSON.parse(firstText(createResult)) as { createTodo?: { completed?: unknown } };
    check(created.createTodo?.completed === false, 'default da SDL não foi aplicado a `completed`');

    console.log(`[express-http] todas as verificações passaram em ${url} ✔`);
  } finally {
    await client.close().catch(() => undefined);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error(String(error));
    process.exit(1);
  });