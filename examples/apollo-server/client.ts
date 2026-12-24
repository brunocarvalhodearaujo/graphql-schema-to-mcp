/**
 * História: Apollo Server v6 plugin — lado cliente.
 *
 * Conecta ao listener MCP dedicado da história via `StreamableHTTPClientTransport` e
 * verifica as três promessas centrais da integração (spec.md US1): descoberta 1:1 das
 * tools derivadas do schema hospedado pelo Apollo, execução real de uma tool e o envelope
 * canônico de entrada inválida visível ao cliente (SC-004). A URL vem de `--url <url>`;
 * o padrão é http://127.0.0.1:3001/mcp.
 *
 * Executar (em outro terminal, com o servidor no ar):
 *   npm run example:apollo:client
 */

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { CallToolResult, Tool } from '@modelcontextprotocol/client';

/** Falha a história com mensagem clara (sai com código ≠ 0). */
function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`[apollo-server] verificação falhou: ${message}`);
}

/** Extrai o primeiro bloco de texto da resposta da tool (mesmo helper das outras histórias). */
function firstText(result: CallToolResult | { toolResult?: unknown }): string {
  const blocks = 'content' in result ? result.content : [];
  const block = blocks.find((item) => item.type === 'text');
  if (!block || block.type !== 'text') throw new Error('[apollo-server] resposta sem conteúdo textual');
  return block.text;
}

/** Nomes esperados: determinísticos do SDL de demonstração (createTodo → create-todo etc.). */
const expectedTools = ['create-todo', 'greet', 'todo'];

function parseArgs(argv: readonly string[]): { url: string } {
  const index = argv.indexOf('--url');
  if (index !== -1 && argv[index + 1]) return { url: argv[index + 1] };
  return { url: 'http://127.0.0.1:3001/mcp' };
}

async function main(): Promise<void> {
  const { url } = parseArgs(process.argv.slice(2));

  const transport = new StreamableHTTPClientTransport(new URL(url));
  const client = new Client({ name: 'apollo-server-client', version: '1.0.0' });

  try {
    await client.connect(transport);

    // 1) Descoberta (SC-001): as tools expostas pelo plugin são exatamente as do mapeamento.
    const { tools } = await client.listTools();
    const actualNames = tools.map((tool: Tool) => tool.name).sort();
    check(
      actualNames.join(',') === expectedTools.join(','),
      `tools/list esperava [${expectedTools.join(', ')}], recebeu [${actualNames.join(', ')}]`
    );

    // 2) Execução real: a tool roda contra o schema que o Apollo Server hospeda.
    const greetResult = await client.callTool({ name: 'greet', arguments: { name: 'Apollo' } });
    const greetPayload = JSON.parse(firstText(greetResult)) as { greet?: unknown };
    check(greetPayload.greet === 'Olá, Apollo!', `greet retornou inesperado: ${JSON.stringify(greetPayload)}`);

    // 3) SC-004: entrada inválida chega ao cliente como envelope canônico em uma linha —
    // sem stack trace nem internals do hospedeiro.
    const invalid = await client.callTool({ name: 'create-todo', arguments: {} });
    check(invalid.isError === true, 'entrada inválida deveria retornar isError=true');
    const envelope = firstText(invalid);
    check(
      /^\[graphql-schema-to-mcp\] INVALID_INPUT: .+ \| field=title$/.test(envelope),
      `envelope canônico esperado, recebeu: ${envelope}`
    );
    check(!envelope.includes('\n'), 'envelope deve ser uma única linha');

    console.log(`[apollo-server] todas as verificações passaram em ${url} ✔`);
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