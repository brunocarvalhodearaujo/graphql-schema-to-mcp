/**
 * História: quickstart via stdio — lado cliente.
 *
 * O que um "host" MCP escreveria para consumir o servidor acima: subir o servidor via
 * `StdioClientTransport`, listar as tools geradas, validar os metadados derivados do SDL
 * (nomes kebab-case + descrições preservadas) e chamar uma tool de Query e uma de
 * Mutation — incluindo um argumento com default da SDL (`completed` omitido ⇒ `false`).
 *
 * A história é auto-verificável: falhas lançam erro e o processo sai com código ≠ 0.
 */

import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import type { CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

/** Falha a história com mensagem clara (sai com código ≠ 0). */
function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`[quickstart-stdio] verificação falhou: ${message}`);
}

/**
 * Extrai o primeiro bloco de texto da resposta da tool. O SDK v1 tipa o retorno de
 * `callTool` como união (resultado normal com `content` + variante de task sem `content`);
 * a guard abaixo cobre ambas — nas histórias só usamos a variante normal.
 */
function firstText(result: CallToolResult | { toolResult?: unknown }): string {
  const blocks = 'content' in result ? result.content : [];
  const block = blocks.find((item) => item.type === 'text');
  if (!block || block.type !== 'text') throw new Error('[quickstart-stdio] resposta sem conteúdo textual');
  return block.text;
}

/** Nomes das tools esperados, derivados deterministicamente do SDL de demonstração. */
const expectedTools = ['create-todo', 'greet', 'todo'];

async function main(): Promise<void> {
  const serverScript = path.join(__dirname, 'server.js');

  const transport = new StdioClientTransport({ command: process.execPath, args: [serverScript] });
  const client = new Client({ name: 'quickstart-stdio-client', version: '1.0.0' });

  try {
    await client.connect(transport);

    // 1) Descoberta: tools/list deve refletir todos os campos de Query/Mutation do SDL.
    const { tools } = await client.listTools();
    const actualNames = tools.map((tool: Tool) => tool.name).sort();
    check(
      actualNames.join(',') === expectedTools.join(','),
      `tools/list esperava [${expectedTools.join(', ')}], recebeu [${actualNames.join(', ')}]`
    );

    // 2) Metadados preservados (FR-003): nome vem do campo SDL normalizado; descrição da SDL.
    const greet = tools.find((tool: Tool) => tool.name === 'greet');
    check(Boolean(greet?.description), 'tool `greet` sem descrição — esperada do field description na SDL');

    // 3) Query com argumento obrigatório: `greet(name: "Bruno")` → saudação.
    const greetResult = await client.callTool({ name: 'greet', arguments: { name: 'Bruno' } });
    const greetPayload = JSON.parse(firstText(greetResult)) as { greet?: unknown };
    check(greetPayload.greet === 'Olá, Bruno!', `greet retornou inesperado: ${JSON.stringify(greetPayload)}`);

    // 4) Mutation com default da SDL: `completed` omitido ⇒ GraphQL aplica `false`.
    const createResult = await client.callTool({
      name: 'create-todo',
      arguments: { title: 'Comprar café' },
    });
    const created = JSON.parse(firstText(createResult)) as {
      createTodo?: { id?: string; title?: string; completed?: unknown };
    };
    check(created.createTodo?.title === 'Comprar café', 'create-todo não retornou o título informado');
    check(created.createTodo?.completed === false, 'default da SDL não foi aplicado a `completed`');

    console.log('[quickstart-stdio] todas as verificações passaram ✔');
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