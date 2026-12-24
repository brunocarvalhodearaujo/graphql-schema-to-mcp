# Spec Kit PT-BR (preset)

Preset customizado que faz o Spec Kit gerar especificação, plano, tarefas e
constituição em **português brasileiro**, mantendo códigos/identificadores em inglês.

## Uso

```bash
specify init meu-proj --integration copilot   # ou seu agente
cd meu-proj
specify preset add --dev /caminho/do/speckit-ptbr --priority 10
specify preset list
specify preset resolve spec-template
```

Observações:
- Overrides de comandos só são materializados para integrações que suportam
  isso (não para `generic`). As camadas de templates e constituição funcionam sempre.
- A constituição é criada apenas no `init` (uma vez); se já existir, é preservada.
