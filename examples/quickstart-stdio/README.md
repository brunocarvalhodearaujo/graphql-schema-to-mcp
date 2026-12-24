# quickstart-stdio — GraphQL → MCP em uma linha

A menor história possível: construir um schema GraphQL, criar um `McpServer` e chamar
`schemaToMcp()` **uma única vez**. Cada campo de `Query`/`Mutation` vira automaticamente
uma tool MCP com nome kebab-case determinístico (`createTodo` → `create-todo`), descrição
preservada da SDL e entrada validada por JSON Schema derivado dos tipos GraphQL.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| [`server.ts`](./server.ts) | O servidor que você faria deploy (stdio). |
| [`client.ts`](./client.ts) | O host: sobe o servidor via `StdioClientTransport`, lista as tools e chama uma Query + uma Mutation. |

## Executar

```bash
npm run example:stdio
```

O client compila a história (`tsc -p tsconfig.examples.json`), sobe o próprio servidor
child process e termina com código 0 se todas as verificações passaram:

1. `tools/list` contém exatamente `create-todo`, `greet` e `todo`;
2. a tool `greet` carrega a descrição do field na SDL (FR-003);
3. `greet(name: "Bruno")` → `"Olá, Bruno!"`;
4. `create-todo(title: ...)` sem `completed` aplica o default da SDL (`false`).

## O que observar

- Nenhuma declaração manual de tools — só o schema (Princípio I da constituição).
- Argumentos com default na SDL são opcionais no JSON Schema e o default é aplicado pelo
  próprio GraphQL na execução.