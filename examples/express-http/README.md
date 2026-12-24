# express-http — servidor MCP stateless sobre Express

Serve o schema de demonstração via **Streamable HTTP** em `POST /mcp`, no padrão de
transporte do SDK: `StreamableHTTPServerTransport({ sessionIdGenerator: undefined })`
— sem sessão, transport novo por request e fechamento quando a resposta termina. Isso
permite instâncias horizontais atrás de um load balancer **sem sticky sessions**.

`enableJsonResponse: true` faz o servidor responder JSON direto (em vez de stream SSE),
o que simplifica clientes simples como o da história.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| [`server.ts`](./server.ts) | Express + `node:http`: endpoint MCP stateless em `/mcp`. |
| [`client.ts`](./client.ts) | Cliente via `StreamableHTTPClientTransport`; verifica descoberta e chamadas. |

## Executar (dois terminais)

```bash
# terminal 1 — servidor (porta padrão 3000; ajuste com PORT=…):
npm run example:http:server

# terminal 2 — cliente (verifica e sai com código 0):
npm run example:http:client
# ou apontando para outra instância:
node dist-examples/examples/express-http/client.js --url http://127.0.0.1:4000/mcp
```

## O que observar

- **Stateless ≠ sem dados de aplicação**: a sessão MCP morre com cada request; o estado
  do schema de demonstração (lista de todos) vive no módulo compartilhado e sobrevive —
  é exatamente onde entraria um banco de dados numa aplicação real.
- `GET /mcp` retorna 405: sem sessão não há stream SSE para assinar.
- Erros internos viram JSON-RPC `-32603` genérico — nada de stack traces ao cliente
  (constituição, Princípio II).