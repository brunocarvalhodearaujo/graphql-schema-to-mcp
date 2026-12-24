---

description: "Template de lista de tarefas para implementação do recurso"
---

# Tarefas: [NOME DO RECURSO]

**Entrada**: Documentos de design de `/specs/[###-feature-name]/`

**Pré-requisitos**: plan.md (obrigatório), spec.md (obrigatório para histórias de usuário), research.md, data-model.md, contracts/

**Testes**: Os exemplos abaixo incluem tarefas de teste. Testes são OPCIONAIS — inclua-os somente se a especificação do recurso solicitar explicitamente.

**Organização**: As tarefas são agrupadas por história de usuário para permitir implementação e testes independentes de cada história.

## Formato: `[ID] [P?] [História] Descrição`

- **[P]**: Pode rodar em paralelo (arquivos diferentes, sem dependências)
- **[História]**: Indica a qual história de usuário a tarefa pertence (ex.: US1, US2, US3)
- Inclua caminhos exatos de arquivos nas descrições

## Convenções de Caminho

- **Projeto único**: `src/`, `tests/` na raiz do repositório
- **Aplicação web**: `backend/src/`, `frontend/src/`
- **Mobile**: `api/src/`, `ios/src/` ou `android/src/`
- Os caminhos abaixo assumem projeto único — ajuste conforme a estrutura do plan.md

<!--
  IMPORTANTE: As tarefas abaixo são EXEMPLOS apenas para ilustração.
  O comando __SPECKIT_COMMAND_TASKS__ DEVE substituí-las por tarefas reais baseadas em:
  - Histórias de usuário do spec.md (com prioridades P1, P2, P3...)
  - Requisitos funcionais do plan.md
  - Entidades do data-model.md
  - Endpoints do contracts/

  NÃO mantenha estas tarefas de exemplo no arquivo tasks.md gerado.
-->

## Fase 1: Configuração (Infraestrutura Compartilhada)

**Propósito**: Inicialização do projeto e estrutura básica

- [ ] T001 Criar a estrutura do projeto conforme o plano de implementação
- [ ] T002 Inicializar o projeto [linguagem] com dependências [framework]
- [ ] T003 [P] Configurar ferramentas de linting e formatação

---

## Fase 2: Fundacional (Pré-requisitos Bloqueantes)

**Propósito**: Infraestrutura central que DEVE estar completa antes de QUALQUER história de usuário ser implementada

**⚠️ CRÍTICO**: Nenhuma história de usuário pode começar até esta fase estar concluída

- [ ] T004 Configurar schema do banco de dados e framework de migrações
- [ ] T005 [P] Implementar framework de autenticação/autorização
- [ ] T006 [P] Configurar roteamento de API e estrutura de middleware
- [ ] T007 Criar modelos/entidades base dos quais todas as histórias dependem
- [ ] T008 Configurar tratamento de erros e infraestrutura de logging
- [ ] T009 Configurar gerenciamento de variáveis de ambiente

**Checkpoint**: Fundação pronta — a implementação das histórias pode começar em paralelo

---

## Fase 3: História de Usuário 1 - [Título] (Prioridade: P1) 🎯 MVP

**Objetivo**: [Breve descrição do que esta história entrega]

**Teste independente**: [Como verificar que esta história funciona sozinha]

### Testes da História 1 (OPCIONAL — somente se testes forem solicitados) ⚠️

> **NOTA: Escreva estes testes PRIMEIRO e garanta que FALHEM antes da implementação**

- [ ] T010 [P] [US1] Teste de contrato para [endpoint] em tests/contract/test_[nome].py
- [ ] T011 [P] [US1] Teste de integração para [jornada do usuário] em tests/integration/test_[nome].py

### Implementação da História 1

- [ ] T012 [P] [US1] Criar modelo [Entidade1] em src/models/[entidade1].py
- [ ] T013 [P] [US1] Criar modelo [Entidade2] em src/models/[entidade2].py
- [ ] T014 [US1] Implementar [Serviço] em src/services/[serviço].py (depende de T012, T013)
- [ ] T015 [US1] Implementar [endpoint/funcionalidade] em src/[local]/[arquivo].py
- [ ] T016 [US1] Adicionar validação e tratamento de erros
- [ ] T017 [US1] Adicionar logging para as operações da história 1

**Checkpoint**: Nesta altura, a História de Usuário 1 deve estar totalmente funcional e testável de forma independente

---

## Fase 4: História de Usuário 2 - [Título] (Prioridade: P2)

[Segue o mesmo padrão das fases anteriores — objetivos, testes opcionais, implementação, checkpoint]

---

## Fase N: Refinamento & Preocupações Transversais

**Propósito**: Melhorias que afetam várias histórias de usuário

- [ ] TXXX [P] Atualizações de documentação em docs/
- [ ] TXXX Limpeza de código e refatoração
- [ ] TXXX Otimização de desempenho em todas as histórias
- [ ] TXXX Hardening de segurança
- [ ] TXXX Validar quickstart.md

---

## Dependências & Ordem de Execução

### Dependências entre Fases

- **Configuração (Fase 1)**: Sem dependências — pode começar imediatamente
- **Fundacional (Fase 2)**: Depende da Fase 1 — BLOQUEIA todas as histórias
- **Histórias de Usuário (Fase 3+)**: Todas dependem da conclusão da fase Fundacional
  - Histórias podem prosseguir em paralelo (se houver capacidade)
  - Ou sequencialmente por prioridade (P1 → P2 → P3)

### Estratégia MVP Primeiro (Somente História de Usuário 1)

1. Conclua a Fase 1: Configuração
2. Conclua a Fase 2: Fundacional (CRÍTICO — bloqueia todas as histórias)
3. Conclua a Fase 3: História de Usuário 1
4. **PARE E VALIDE**: Teste a História 1 de forma independente
5. Implante/demonstre se estiver pronta

---

## Notas

- Tarefas [P] = arquivos diferentes, sem dependências
- O rótulo [História] mapeia a tarefa à história de usuário específica para rastreabilidade
- Cada história deve ser completável e testável de forma independente
- Verifique que os testes falham antes de implementar
- Faça commit após cada tarefa ou grupo lógico
