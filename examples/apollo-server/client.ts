/**
 * História: Apollo Server v6 plugin — lado cliente.
 *
 * Conecta ao listener MCP dedicado da história via `StreamableHTTPClientTransport` e
 * verifica as promessas centrais da integração (spec.md US1): descoberta 1:1 das
 * tools derivadas do schema hospedado pelo Apollo, execução real de uma tool e o envelope
 * canônico de entrada inválida visível ao cliente (SC-004). A URL vem de `--url <url>`;
 * o padrão é http://127.0.0.1:3001/mcp.
 *
 * Feature 005 (quickstart V7): o cliente envia o header personalizado `x-token` e afirma
 * que a saída do resolver `greet` reflete EXATAMENTE esse valor — paridade com o contrato
 * do `expressMiddleware` em um servidor Apollo real. Uma segunda conexão SEM o header pinna
 * a retrocompatibilidade: sem factory/contexto observado, a saudação volta ao formato
 * original (G-C3). Valores de teste óbvios — nunca credenciais reais (quickstart V4).
 *
 * Executar (em outro terminal, com o servidor no ar):
 *   npm run example:apollo:client
 */

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { CallToolResult, Tool } from '@modelcontextprotocol/client';

/** Header personalizado e valor óbvio de teste enviados ao listener MCP (quickstart V7). */
const CONTEXT_HEADER = 'x-token';
const TEST_TOKEN = 'segredo-de-teste';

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

  // Conexão PRINCIPAL: com o header personalizado — a fábrica de contexto do plugin (V7)
  // lê este header e o valor chega aos resolvers da troca MCP.
  const transport = new StreamableHTTPClientTransport(new URL(url), {
    requestInit: { headers: { [CONTEXT_HEADER]: TEST_TOKEN } },
  });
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

    // 2) Execução real + feature 005 (V7): a tool roda contra o schema que o Apollo Server
    // hospeda E o resolver `greet` ecoa o header enviado — saída reflete EXCLUSIVAMENTE o
    // valor computado para ESTA requisição.
    const greetResult = await client.callTool({ name: 'greet', arguments: { name: 'Apollo' } });
    const greetPayload = JSON.parse(firstText(greetResult)) as { greet?: unknown };
    check(
      greetPayload.greet === `Olá, Apollo! (${CONTEXT_HEADER}=${TEST_TOKEN})`,
      `greet deveria ecoar o header ${CONTEXT_HEADER}, retornou: ${JSON.stringify(greetPayload)}`
    );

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

    // 4) Pin de retrocompatibilidade (G-C3): segunda conexão SEM o header — a saudação volta
    // ao formato original; nenhum contexto "fantasma" é inventado quando o valor não chega.
    const plainTransport = new StreamableHTTPClientTransport(new URL(url));
    const plainClient = new Client({ name: 'apollo-server-plain-client', version: '1.0.0' });
    try {
      await plainClient.connect(plainTransport);
      const plainResult = await plainClient.callTool({ name: 'greet', arguments: { name: 'Apollo' } });
      const plainPayload = JSON.parse(firstText(plainResult)) as { greet?: unknown };
      check(plainPayload.greet === 'Olá, Apollo!', `sem header a saudação deveria ser original, retornou: ${JSON.stringify(plainPayload)}`);
    } finally {
      await plainClient.close().catch(() => undefined);
    }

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