# Modelo de Dados: Compatibilidade com GraphQL-JS >= 16

**Recurso**: `003-graphql-16-compat` | **Fase 1 do plano**

Esta feature não introduz estado em runtime nem persistência. As "entidades" da spec (Faixa de
versões suportada, Série validada) são artefatos de metadados/documentação governados por três locais
de verdade estáticos; este documento define cada uma, seus campos, invariantes e onde vivem — mais as
estruturas internas mínimas que a implementação toca (read dual-versione de defaults).

## Entidade 1 — Faixa de versões suportada

Representa o intervalo contínuo de séries do GraphQL-JS aceito pela biblioteca. É a entidade central
da feature: governa instalação, testes e comunicação ao consumidor.

| Campo | Tipo/Formato | Valor desta feature | Origem (local de verdade) |
|-------|--------------|---------------------|---------------------------|
| `min` | série major do GraphQL-JS | `16` | `package.json → dependencies.graphql` (range) |
| `maxExclusive` | série major excluída | `18` | idem (upper bound do range) |
| `seriesDeclaradas` | lista de majors dentro da faixa | `[16, 17]` | metadados públicos do pacote + docs (FR-002/FR-007) |
| `sérieAtualDoRepo` | série em uso na branch | `17` | lockfile/árvore de dev; linha de base de comparação |

**Invariantes**:

- I1. A faixa é declarada **exclusivamente** no campo `dependencies.graphql` do pacote publicado —
  nenhum runtime version-check (research D5); a resolução npm é o mecanismo de sinalização de fora-da-faixa.
- I2. Toda afirmação de suporte pressupõe validação pela suíte completa na série em questão (FR-004):
  faixa declarada sem série validada não pode ser afirmada nos docs como "suportada/testada".
- I3. Nenhuma série major fora do range é implícita: entrar na faixa exige nova feature/PR com matriz
  atualizada (caso de borda da spec).

## Entidade 2 — Série validada

Registro individual das séries contra as quais a suíte foi executada com sucesso dentro da faixa.
Alimenta a honestidade da afirmação de compatibilidade nos docs (e o caso de borda "série declarada
mas ainda não validada").

| Campo | Tipo/Formato | Exemplo atual | Origem |
|-------|--------------|---------------|--------|
| `major` | número da série major | `16`, `17` | matriz CI (`test-matrix.yml`) |
| `versaoExecutada` | versão exata resolvida | `16.15.0`, `17.1.0` | artefato do job de CI / lockfile do spike |
| `resultado` | veredito da execução | `166/166 testes verdes; cobertura ≥95% nas 4 métricas` | saída jest + summary do job |
| `dataValidacao` | ISO date | data do commit que produziu o registro | CI |
| `observacoes` | texto livre | "suite roda com os patches desta feature" | mantenedor |

**Invariantes**:

- I4. Um registro de série validada só existe se a execução foi **real e isolada** (dependência
  substituída para a série, fresh install — sem lockfile herdado), conforme D6/research; herdar um job
  verde da série atual não valida outra série.
- I5. A documentação pública lista exatamente as séries validadas (não "todas as teóricamente
  compatíveis") — cumpre o caso de borda da spec e SC-004.

## Estruturas internas mínimas tocadas pela implementação

### `defaultJSValueOf` em `src/mapping/type-to-zod.ts` (E1 do research)

Leitura dual-versione do default de argumento, sem novo estado:

```
entrada: InputValueSource + GraphQLSchema
1. se value.astNode?.defaultValue presente → valueFromAST(...)          // neutro entre séries (caminho AST)
2. senão, se value.default é { value } → retorna value.default.value     // forma moderna (série ≥17)
3. senão → retorna value.defaultValue                                    // forma legada (série ≤16; já coercado)
```

Invariantes:

- I6. A ordem 2→3 preserva o comportamento atual da série do repo quando `default` está presente
  (não-regressão) e só entra na forma legada quando ausente — nada muda para consumidores hoje em v17.
- I7. Fixtures de teste usam exclusivamente a forma legada `defaultValue`, aceita e normalizada
  equivalentemente nas duas séries (medido: tsc + suíte verdes em ambas).

### Ganhos de tipo (E2)

`GraphQLField` → `GraphQLField<any, any>` nos 3 pontos do código — puramente declaracional; nenhuma
estrutura nova, zero efeito runtime.

### Mock neutro de versão nos specs (E3)

Objeto de mock hoisted com dois campos funcionais além dos exports reais: `graphql` (função plain que
delega para a implementação real) e o gancho `__forceGraphqlRejection(fn | null)` usado apenas pelos
dois testes catastróficos, com limpeza em `finally`. Invariante I8: nenhum outro teste no arquivo é
afetado (`...actual` preserva todos os demais exports; o gancho é module-scoped e sempre restaurado).

## Onde vivem as entidades na implementação

| Entidade | Local físico | Natureza |
|----------|--------------|----------|
| Faixa de versões suportada | `package.json` (range da dependência) + docs públicos | metadado publicado — sem código runtime (I1) |
| Série validada | matriz CI `.github/workflows/test-matrix.yml` + registro nos docs (README/AGENTS) | evidência operacional + comunicação (I2/I5) |
| Leitura dual de defaults | `src/mapping/type-to-zod.ts` | código — único ponto funcional dependente de série no fluxo principal |

**Decisão registrada**: nenhuma das entidades vira uma classe/modulo TypeScript. Modelá-las como tipos
ou estado runtime seria complexidade sem consumidor (YAGNI); a spec pede metadados + evidência, não
abstração — o quickstart e o contrato normativo cobrem a verificação.
