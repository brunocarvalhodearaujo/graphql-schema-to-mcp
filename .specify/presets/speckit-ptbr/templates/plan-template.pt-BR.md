# Plano de Implementação: [RECURSO]

**Branch**: `[###-feature-name]` | **Data**: [DATA] | **Spec**: [spec.md](./spec.md)

**Nota**: Este template é preenchido pelo comando `__SPECKIT_COMMAND_PLAN__`; a definição do comando descreve o fluxo de execução.

## Resumo

[Extrair da especificação: requisito principal + abordagem técnica resultante da pesquisa]

## Contexto Técnico

<!--
  AÇÃO OBRIGATÓRIA: Substitua o conteúdo desta seção pelos detalhes técnicos
  do projeto. A estrutura abaixo é apenas orientativa.
-->

**Linguagem/Versão**: [ex.: Python 3.11, Swift 5.9, Rust 1.75 ou NEEDS CLARIFICATION]

**Dependências principais**: [ex.: FastAPI, UIKit, LLVM ou NEEDS CLARIFICATION]

**Armazenamento**: [se aplicável, ex.: PostgreSQL, CoreData, arquivos ou N/A]

**Testes**: [ex.: pytest, XCTest, cargo test ou NEEDS CLARIFICATION]

**Plataforma de destino**: [ex.: servidor Linux, iOS 15+, WASM ou NEEDS CLARIFICATION]

**Tipo de projeto**: [ex.: biblioteca/cli/web-service/mobile-app/compiler/desktop-app ou NEEDS CLARIFICATION]

**Metas de desempenho**: [específico do domínio, ex.: 1.000 req/s, 10 mil linhas/seg, 60 fps ou NEEDS CLARIFICATION]

**Restrições**: [ex.: p95 <200ms, memória <100MB, funciona offline ou NEEDS CLARIFICATION]

**Escala/escopo**: [ex.: 10 mil usuários, 1M de LOC, 50 telas ou NEEDS CLARIFICATION]

## Verificação da Constituição

*PORTÃO (GATE): Deve passar antes da pesquisa da Fase 0. Reavaliar após o design da Fase 1.*

[Portões definidos com base no arquivo constitution]

## Estrutura do Projeto

### Documentação (este recurso)

```text
specs/[###-feature]/
├── plan.md              # Este arquivo (saída do comando __SPECKIT_COMMAND_PLAN__)
├── research.md          # Saída da Fase 0 (__SPECKIT_COMMAND_PLAN__)
├── data-model.md        # Saída da Fase 1 (__SPECKIT_COMMAND_PLAN__)
├── quickstart.md        # Saída da Fase 1 (__SPECKIT_COMMAND_PLAN__)
├── contracts/           # Saída da Fase 1 (__SPECKIT_COMMAND_PLAN__)
└── tasks.md             # Saída da Fase 2 (comando __SPECKIT_COMMAND_TASKS__ - NÃO criado por __SPECKIT_COMMAND_PLAN__)
```

### Código-Fonte (raiz do repositório)

```text
# [REMOVER SE NÃO FOR USADO] Opção 1: Projeto único (PADRÃO)
src/
├── models/
├── services/
├── cli/
└── lib/

tests/
├── contract/
├── integration/
└── unit/

# [REMOVER SE NÃO FOR USADO] Opção 2: Aplicação web (quando "frontend" + "backend" forem detectados)
backend/
├── src/
│   ├── models/
│   ├── services/
│   └── api/
└── tests/

frontend/
├── src/
│   ├── components/
│   ├── pages/
│   └── services/
└── tests/
```

**Decisão de estrutura**: [Documente a estrutura selecionada e referencie os
diretórios reais capturados acima]

## Rastreamento de Complexidade

> **Preencha SOMENTE se a Verificação da Constituição tiver violações que precisam ser justificadas**

| Violação | Por que é necessário | Por que alternativa mais simples foi rejeitada |
|-----------|------------|-------------------------------------|
| [ex.: 4º projeto] | [necessidade atual] | [por que 3 projetos são insuficientes] |
| [ex.: Repository pattern] | [problema específico] | [por que acesso direto ao DB é insuficiente] |
