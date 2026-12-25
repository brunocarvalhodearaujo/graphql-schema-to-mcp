# Quickstart: apolloMcpPlugin sobre http.Server Externo

**Recurso**: `006-external-httpserver` | **Contrato**: [contracts/external-httpserver-plugin.md](./contracts/external-httpserver-plugin.md)

## Uso mínimo (biblioteca)

```ts
import http from 'node:http';
import { ApolloServer } from '@apollo/server'; // devDep do exemplo; o pacote importa apenas TIPOS desse módulo (apagados em runtime — nenhuma dependência de valor)
import { apolloMcpPlugin } from 'graphql-schema-to-mcp';

const app = http.createServer((req, res) => {
  if (req.url?.startsWith('/health')) {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('ok');
    return;
  }
  // ...suinhas rotas existentes do chamador...
});

const plugin = apolloMcpPlugin({ httpServer: app }); // valida SÍNCRONAMENTE (sem port)
const server = new ApolloServer({ schema, plugins: [plugin] });

await server.start();          // dispara serverWillStart → anexa POST /mcp em `app`
await app.listen(4000);        // bind é SEMPRE do chamador — o plugin nunca vincula nem fecha

// ...shutdown do chamador...
await server.stop();           // drainServer/serverWillStop dos plugins (gracioso)
app.close(() => console.log('liberado'));
```

`POST http://127.0.0.1:4000/mcp` responde o MCP stateless; `/health` e demais rotas seguem idênticas sem o plugin (G-E2).

## Verificação automatizada (após Fase 2)

```bash
npm run build        # compila src/ → dist/ (tsc)
npm test             # Jest, cobertura global ≥95% — suítes de src/apollo migradas p/ modo externo
npx tsc -p tsconfig.examples.json --noEmit   # exemplos typecheck
```

## Exemplo Apollo migrado (`examples/apollo-server/`)

Topologia única servidor (D7 da research): o exemplo cria seu `http.Server` com rota `/health`, registra o plugin sobre ele, sobe um `ApolloServer` real com `server.start()` (ciclo de vida genuíno → anexação), serve GraphQL via `executeOperation` e unifica as portas:

```bash
npm run example:apollo            # servidor em http://127.0.0.1:4000 (GRAPHQL + /mcp + /health)
npm run example:apollo:client     # verifica tools/greet-echo(x-token)/envelope canônico na MESMA porta
```

Sem `startStandaloneServer` e sem shim `standalone.d.ts` (removidos); o cliente usa a URL default `http://127.0.0.1:4000/mcp` (aceita `--url`).

## Verificação manual rápida

```bash
npm run example:apollo &
curl -s -X POST http://127.0.0.1:4000/mcp \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'   # lista as tools do schema
curl -s http://127.0.0.1:4000/health                    # pass-through intacto → "ok"
```

## Migrando de 1.x (release MAJOR)

| Antes | Depois |
|---|---|
| `apolloMcpPlugin({ port: 3001 })` | `apolloMcpPlugin({ httpServer: meuServidorHttp })` |
| Porta dedicada do MCP | Nenhuma — MCP vive na porta do chamador |
| Bind/close pelo plugin | Bind/close exclusivamente do chamador |

JS sem tipos que ainda passe `port` recebe erro canônico síncrono na fábrica (`SCHEMA_ERROR`, `field=port`) com mensagem de migração — nenhum fallback abre porta. Duas instâncias no mesmo servidor falham deterministicamente (`SCHEMA_ERROR`, `field=httpServer`).

## Critérios de saída (spec)

- SC-001..SC-004 verde na suíte; `examples/` compilando e rodando contra o modo externo; cobertura ≥95%; `AGENTS.md`/README atualizados com a remoção do `port` e a nota MAJOR.
