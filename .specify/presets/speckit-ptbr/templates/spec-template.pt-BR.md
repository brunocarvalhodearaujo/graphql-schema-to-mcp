# Especificação do Recurso: [NOME DO RECURSO]

**Branch da Funcionalidade**: `[###-feature-name]`

**Criada em**: [DATA]

**Status**: Rascunho

**Entrada**: Descrição do usuário: "$ARGUMENTS"

## Cenários de Usuário & Testes *(obrigatório)*

<!--
  IMPORTANTE: As histórias de usuário DEVEM ser PRIORIZADAS como jornadas
  ordenadas por importância. Cada história/jornada deve ser INDEPENDENTEMENTE
  TESTÁVEL — ou seja, mesmo implementando apenas UMA dela deve-se ter um MVP
  (Produto Mínimo Viável) que entrega valor.

  Atribua prioridade (P1, P2, P3, etc.) a cada história, sendo P1 a mais crítica.
-->

### História de Usuário 1 - [Título breve] (Prioridade: P1)

[Descreva esta jornada de usuário em linguagem simples]

**Por que esta prioridade**: [Explique o valor e por que recebe esse nível de prioridade]

**Teste independente**: [Descreva como testar isso sozinha — ex.: "Pode ser totalmente testado com [ação específica] e entrega [valor específico]"]

**Cenários de Aceitação**:

1. **Dado** [estado inicial], **Quando** [ação], **Então** [resultado esperado]
2. **Dado** [estado inicial], **Quando** [ação], **Então** [resultado esperado]

---

### História de Usuário 2 - [Título breve] (Prioridade: P2)

[Descreva esta jornada de usuário em linguagem simples]

**Por que esta prioridade**: [Explique o valor e por que recebe esse nível de prioridade]

**Teste independente**: [Descreva como testar isso sozinha]

**Cenários de Aceitação**:

1. **Dado** [estado inicial], **Quando** [ação], **Então** [resultado esperado]

---

### História de Usuário 3 - [Título breve] (Prioridade: P3)

[Descreva esta jornada de usuário em linguagem simples]

**Por que esta prioridade**: [Explique o valor e por que recebe esse nível de prioridade]

**Teste independente**: [Descreva como testar isso sozinha]

**Cenários de Aceitação**:

1. **Dado** [estado inicial], **Quando** [ação], **Então** [resultado esperado]

---

[Adicione mais histórias conforme necessário, cada uma com prioridade atribuída]

### Casos de Borda

- O que acontece quando [condição de limite]?
- Como o sistema lida com [cenário de erro]?

## Requisitos *(obrigatório)*

### Requisitos Funcionais

- **FR-001**: O sistema DEVE (MUST) [capacidade específica, ex.: "permitir que usuários criem contas"]
- **FR-002**: O sistema DEVE (MUST) [ex.: "validar endereços de e-mail"]
- **FR-003**: Os usuários DEVEM ser capazes de [interação principal, ex.: "redefinir a própria senha"]
- **FR-004**: O sistema DEVE (MUST) [requisito de dados, ex.: "persistir preferências do usuário"]
- **FR-005**: O sistema DEVE (MUST) [comportamento, ex.: "registrar todos os eventos de segurança"]

*Exemplo de marcação de requisitos ambíguos:*

- **FR-006**: O sistema DEVE (MUST) autenticar usuários via [NEEDS CLARIFICATION: método de autenticação não especificado - email/senha, SSO, OAuth?]
- **FR-007**: O sistema DEVE (MUST) reter dados do usuário por [NEEDS CLARIFICATION: período de retenção não especificado]

### Entidades-Chave *(incluir se o recurso envolve dados)*

- **[Entidade 1]**: [O que representa, atributos principais sem implementação]
- **[Entidade 2]**: [O que representa, relacionamentos com outras entidades]

## Critérios de Êxito *(obrigatório)*

### Resultados Mensuráveis

- **SC-001**: [Métrica mensurável, ex.: "Usuários completam a criação de conta em menos de 2 minutos"]
- **SC-002**: [Métrica mensurável, ex.: "O sistema suporta 1.000 usuários simultâneos sem degradação"]
- **SC-003**: [Métrica de satisfação, ex.: "90% dos usuários concluem a tarefa principal na primeira tentativa"]
- **SC-004**: [Métrica de negócio, ex.: "Reduzir chamados de suporte relacionados a [X] em 50%"]

## Premissas

- [Premissa sobre o público-alvo, ex.: "Usuários têm conexão estável com a internet"]
- [Premissa sobre escopo, ex.: "Suporte móvel está fora do escopo da v1"]
- [Premissa sobre dados/ambiente, ex.: "O sistema de autenticação existente será reutilizado"]
- [Dependência de sistema/serviço existente, ex.: "Requer acesso à API de perfil de usuário atual"]
