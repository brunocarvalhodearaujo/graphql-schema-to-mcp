# Quickstart de validação: Compatibilidade com GraphQL-JS >= 16

**Recurso**: `003-graphql-16-compat` | **Data**: 2026-12-24

Guia para validar a feature ponta-a-ponta após a implementação. Não contém código de implementação —
apenas pré-requisitos, comandos e resultados esperados (detalhes normativos em
[contracts/dependency-compat.md](./contracts/dependency-compat.md), entidades em
[data-model.md](./data-model.md), medições dos spikes em [research.md](./research.md)).

## Pré-requisitos

- Node.js 22+ e npm; repositório raiz `graphql-to-mcp` clonado e limpo na branch da feature.
- Após a implementação: `npm install` executado no repositório (lockfile com o range novo).
- Nenhuma credencial/segredo é necessária nesta validação.

## V1 — Consumidor com GraphQL-JS 16.x instala sem conflito (FR-001 / G-C1 / SC-003)

Simula o consumidor final empacotando a biblioteca localmente e instalando-a num projeto descartável
com graphql@16:

```bash
# 1. Empacota a biblioteca com o patch aplicado
cd /Users/bruno/Developer/graphql-schema-to-mcp && npm pack

# 2. Projeto descartável consumer-16 (fora do repositório)
mkdir -p consumer-16 && cd consumer-16
npm init -y
npm install graphql@^16 @modelcontextprotocol/server @modelcontextprotocol/client
npm install ../graphql-to-mcp/graphql-schema-to-mcp-<versão>.tgz

# 3. Smoke: carregar + gerar tools de um schema simples com a série 16 resolvida
#    (API real do pacote: schemaToMcp({ schema, mcpServer }) registra sobre um McpServer;
#     listagem via Client em par InMemoryTransport — mesmo padrão dos specs da suíte)
node -e "
const { buildSchema } = require('graphql');
const { McpServer, InMemoryTransport } = require('@modelcontextprotocol/server');
const { Client } = require('@modelcontextprotocol/client');
const { schemaToMcp } = require('graphql-schema-to-mcp');
(async () => {
  console.log('graphql:', require('graphql/package.json').version);   // esperado: 16.x
  const server = new McpServer({ name: 'consumer-smoke', version: '0.0.1' });
  schemaToMcp({ schema: buildSchema('type Query { ping: String }'), mcpServer: server });
  const [st, ct] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  const client = new Client({ name: 'smoke', version: '0.0.1' });
  await client.connect(ct);
  const tools = await client.listTools();
  console.log('tools registradas:', tools.tools.map(t => t.name).join(','));  // esperado: inclui ping
  await client.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
"
```

**Resultado esperado**: nenhum conflito de resolução; `graphql: 16.x`; o pacote carrega e lista a
ferramenta `ping` derivada do schema (comportamento idêntico ao da série atual).

## V2 — Suíte completa em cada série isoladamente (FR-004 / G-C6 / SC-001)

Reproduz localmente o mecanismo da matriz CI (o workflow definitivo é validado no job do GitHub):

```bash
# Série 16 (mínima)
npm pkg set dependencies.graphql="^16"
node -e "const p=require('./package.json'); delete p.devDependencies['@apollo/server']; require('fs').writeFileSync('./package.json', JSON.stringify(p,null,2)+'\n')"
rm -f package-lock.json && npm install
npx tsc --noEmit && npm test

# Série 17 (atual — restaurar o range original no package.json antes)
git checkout package.json package-lock.json   # ou npm pkg set dependencies.graphql=">=16 <18"
rm -f package-lock.json && npm install
npx tsc --noEmit && npm test
```

**Resultados esperados (medidos nos spikes desta fase do plano)**: em ambas as séries, `tsc` sem erros
e jest **12/12 suítes / 166/166 testes** com cobertura Statements ≥95% (spike @16 mediu 99,2%,
@17 99,2%; branches 96,89% em ambos; functions/lines 100%). Qualquer redução abaixo de 95% reprova a
feature.

## V3 — Equivalência cross-series dos contratos (FR-003 / SC-002)

A própria suíte é o contrato: os specs em `src/registration/*.spec.ts` e `src/error-propagation.spec.ts`
pinam nomes, descrições, obrigatoriedade de entradas e formatos de resposta para schemas de referência.
Como V2 roda a suíte inteira em ambas as séries, a igualdade SC-002 é verificada automaticamente — não
há steps adicionais além de observar que nenhum teste foi suprimido/skipped (`Tests: 166 passed, 0 skipped`).

## V4 — Metadados e documentação declaram a faixa (FR-002 / G-C8 / SC-004)

```bash
node -p "require('./package.json').dependencies.graphql"
# esperado: >=16 <18

grep -n ">= *16\|16\\.x\|série 16" README.md README.pt-br.md AGENTS.md
# esperado: faixa declarada + lista fechada de séries validadas, sem implicar suporte a <16
```

**Resultado esperado**: range correto no manifesto publicado; docs públicos citam a mínima (16), as
séries validadas e não sugerem qualquer coisa anterior à 16.

## V5 — Comportamento medido para versão anterior à mínima (FR-006 / G-C10 emendado)

Medição do que realmente acontece quando um consumidor com graphql <16 instala a biblioteca:

```bash
mkdir -p consumer-pre16 && cd consumer-pre16 && npm init -y
npm install graphql@^15            # fora da faixa (ex.: 15.11.0)
npm install ../graphql-to-mcp/graphql-schema-to-mcp-<versão>.tgz
```

**Resultado esperado (medido em npm 11.20.0)**: a instalação **não falha** — exit 0, sem ERESOLVE e
sem warning; o resolvedor monta uma segunda cópia aninhada do graphql (na faixa declarada) sob
`node_modules/graphql-schema-to-mcp/node_modules/`, mantendo o graphql <16 da raiz. Não há erro interno
opaco da biblioteca (não existe runtime check — D5), mas a configuração é fora da faixa e não tem
garantia de contrato; por isso o sinal exigido por FR-006 é **documental** (README(s) + metadados
declaram a faixa e alertam que o npm não rejeita a instalação fora dela). Consumidores com graphql <16
devem alinhar suas versões antes de instalar. A hipótese original ("ERESOLVE na resolução") foi
mediada como falsa — ver a emenda em [research.md](./research.md) (D3) e o G-C10 emendado em
[contracts/dependency-compat.md](./contracts/dependency-compat.md).

## V6 — Não-regressão para consumidores atuais (FR-005 / SC-005)

Coberta por V2 (série 17 com o mesmo código-fonte) e pelos próprios contratos da suíte: nenhum nome de
tool/resource mudou, nenhum envelope de erro diferente. Revisão manual adicional após o PR: diff do
`package.json` contém **apenas** a mudança do range de `graphql` + adições de docs; nenhuma superfície
pública (`src/index.ts` barrel) foi tocada além do permitido pela regra de estabilidade.

## Critérios de aceite consolidados

| Step | Cobre | Resultado esperado-chave |
|------|-------|--------------------------|
| V1 | FR-001, SC-003 | instalação 16.x sem conflito; bridge carrega e gera tools |
| V2 | FR-004, SC-001 | 166/166 + cobertura ≥95% em cada série |
| V3 | FR-003, SC-002 | mesma suíte verde nas duas séries = contratos idênticos |
| V4 | FR-002, SC-004 | range `>=16 <18` no manifesto + docs sem ambiguidade |
| V5 | FR-006 | comportamento medido: install bem-sucedido com cópia aninhada; sinal documental inequívoco nos docs |
| V6 | FR-005, SC-005 | zero mudança pública não anunciada na série atual |
