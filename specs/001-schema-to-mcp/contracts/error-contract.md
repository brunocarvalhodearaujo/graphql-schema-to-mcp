# Contrato de Erros Estruturados

**Recurso**: `001-schema-to-mcp` | **Data**: 2026-12-24

Define o formato único de erro visível ao cliente MCP (FR-008, US3) e as regras do que **nunca** pode vazar.

## Formato

Erros propagados via tools retornam `CallToolResult` com `isError: true` e um único texto estruturado em uma linha legível:

```text
[graphql-schema-to-mcp] <CODE>: <mensagem segura> | field=<nome do campo, se aplicável>
```

Exemplos:

```text
[graphql-schema-to-mcp] INVALID_INPUT: argumento "id" é obrigatório e não pode ser nulo | field=id
[graphql-schema-to-mcp] EXECUTION_ERROR: execução da operação GraphQL falhou (não foi possível resolver o recurso)
[graphql-schema-to-mcp] SCHEMA_ERROR: schema GraphQL inválido recebido na configuração do servidor
```

Para resources, erros de leitura seguem o mesmo envelope (`ReadResourceResult.isError` quando o SDK suportar; fallback documentado: conteúdo de erro com o mesmo texto padronizado).

## Codes (enum fechado)

| Code | Quando ocorre | Exemplo de mensagem segura |
|------|---------------|----------------------------|
| `INVALID_INPUT` | Validação zod falhou antes da execução GraphQL | `"argumento 'ids' deve ser uma lista"` |
| `EXECUTION_ERROR` | Falha ao executar o documento GraphQL ou resource read (resolver ausente, erro de resolver, não encontrado) | `"operação 'todo' retornou erro: <primeira mensagem segura do GraphQLError>"` |
| `SCHEMA_ERROR` | Instância de schema/servidor inválida na entrada da função principal | `"schema GraphQL inválido recebido"` |
| `REGISTRATION_CONFLICT` | Colisão de nomes/URIs não resolvida internamente (deve ser rara — a colisão normal é resolvida por sufixo ordinal no contrato de mapeamento) | `"nome de resource já registrado em contexto externo: 'todos'"` |

## Regras de segurança (não-negociáveis — constituição + FR-008)

1. **Proibido vazar** ao cliente MCP:
   - Stack traces (`err.stack`, file paths, nomes de funções internas);
   - Credenciais/tokens (valores de env vars, headers Authorization, conteúdo de erros que os incluam);
   - SQL/consultas brutas ou detalhes de infraestrutura;
   - Mensagens de erro JavaScript cruas (`TypeError: ...` sem contexto).
2. **Permitido vazar**: nomes de campos GraphQL/zod, códigos deste enum, mensagens `GraphQLError.message` (o próprio GraphQL já sanitiza valores sensíveis por padrão), URIs dos resources.
3. Erros lançados pela função principal em uso programático incorreto (ex.: `schema` ausente) podem ser erros de desenvolvedor **no servidor** — mas quando capturados no caminho MCP devem ser convertidos para o envelope acima antes de chegar ao cliente; log interno pode conter mais detalhes, nunca tokens/segredos.
4. Testes do contrato verificam: nenhum código acima contém `stack`, `Error:`, paths absolutos ou valores lidos de variáveis de ambiente marcadas como sensíveis quando o cliente inspeciona o resultado da tool.

## Mapeamento para JSON-RPC

O SDK converte `isError: true` em resposta de erro estruturada do protocolo MCP; não é necessário (e não se deve) lançar exceções non-SDK dentro de callbacks registrados — sempre retornar o envelope, exceto falhas catastróficas de infraestrutura que o transport tratará como erro interno de servidor (fora do controle da biblioteca).
