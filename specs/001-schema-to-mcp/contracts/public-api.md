# Contrato: API Pública (`schemaToMcp`)

**Recurso**: `001-schema-to-mcp` | **Data**: 2026-12-24

Contrato da superfície pública exportada pelo pacote `graphql-schema-to-mcp`. Este documento é a especificação normativa do que consumidores externos podem esperar; implementação e testes de contrato derivam dele.

## Superfície exportada

```ts
import { type GraphQLSchema } from 'graphql'
import { type McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'

export interface SchemaToMcpOptions {
  /** Schema GraphQL a converter (fonte de verdade única). */
  schema: GraphQLSchema
  /** Servidor MCP que receberá os registros. */
  mcpServer: McpServer
}

/**
 * Registra automaticamente no McpServer os resources/tools derivados do schema.
 * Operação determinística e idempotente por chamada; o schema recebido não é mutado.
 */
export declare function schemaToMcp(options: SchemaToMcpOptions): void
```

A assinatura mínima do prompt (FR-001) é preservada **exatamente**: dois campos obrigatórios, retorno `void`. Nenhuma opção adicional foi adicionada na v1 (YAGNI); extensões futuras (ex.: executor injetado para schema remoto — D5 do research) serão adições retrocompatíveis de campos opcionais.

## Pré-condições de entrada

| Entrada | Pré-condição | Violação → comportamento |
|---------|--------------|--------------------------|
| `options` | deve ser objeto com ambos os campos | `TypeError`/erro estruturado com code `SCHEMA_ERROR` e mensagem segura (sem stack ao cliente final se propagado via tool; lançamento síncrono é aceitável para uso programático incorreto — documentar no README) |
| `schema` | instância válida de `GraphQLSchema` (`isSpecuredSchema`/instanceof) | Erro estruturado `SCHEMA_ERROR`: "invalid GraphQL schema instance" — sem ecoar o objeto |
| `mcpServer` | instância `McpServer` conectável | Erro estruturado `SCHEMA_ERROR` análogo |

## Garantias pós-execução (o que o consumidor pode assumir)

1. **Cobertura de descoberta**: após a chamada, `tools/list` do servidor inclui uma tool para cada campo não-interno de `Query` e `Mutation`; `resources/list` + templates incluem os artifacts derivados dos tipos (regra exata em [schema-mapping.md](./schema-mapping.md)).
2. **Metadados preservados**: descrições e defaults do schema aparecem nos registros correspondentes quando existirem (FR-003).
3. **Validação de entradas**: cada tool valida seus argumentos conforme a tabela de mapeamento; argumento obrigatório ausente/inválido resulta em erro estruturado `INVALID_INPUT` **antes** de qualquer execução GraphQL.
4. **Statelessness**: nenhum estado é mantido entre chamadas; o mesmo `McpServer` pode ser conectado a transportes diferentes (ex.: um por request no modo stateless) sem re-registro.
5. **Não mutação**: o `GraphQLSchema` fornecido não é alterado pela biblioteca.
6. **Determinismo**: mesma entrada ⇒ mesmos nomes/URIs/registros; renomes são mudanças incompatíveis (MAJOR — constituição).

## Erros propagados ao cliente MCP

Formato único definido em [error-contract.md](./error-contract.md). Resumo: falhas de validação de input e de execução retornam `isError: true` com texto estruturado legível; nunca stack trace, paths de sistema ou valores de segredos/tokens.

## Exemplo mínimo de uso (contratual)

```ts
import { buildSchema } from 'graphql'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { schemaToMcp } from 'graphql-schema-to-mcp'

const mcpServer = new McpServer({ name: 'demo', version: '1.0.0' })
schemaToMcp({ schema: buildSchema('type Query { ping: String }'), mcpServer })
// ⇒ 1 tool registrada, nome determinístico derivado de `ping`
```

## O que este contrato NÃO cobre

- Bootstrap de transporte Express/HTTP (responsabilidade do consumidor — padrão stateless demonstrado em `quickstart.md`).
- Autenticação/autorização do próprio servidor MCP (fora do escopo v1 — Premissas do spec).
- Versões futuras do SDK MCP v2 (superfície `registerTool`/`registerResource` permanece a mesma na v2 conforme docs oficiais; migração será feita em incremento separado com testes de contrato atualizados).
