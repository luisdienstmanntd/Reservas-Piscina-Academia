# H5.A — Decisões para o hotel

## Capacidade do vinho e pizza

| Alternativa | Vantagens | Desvantagens e consequências |
|---|---|---|
| A. Impedir excesso | Limite previsível e aplicável atomicamente no servidor. | Pode bloquear exceções legítimas; requer decisão sobre redução abaixo da ocupação, concorrência e grupos. |
| B. Exceção administrativa com confirmação e motivo | Flexibilidade com responsabilização e registro. | Exige definição de quem autoriza, identidade individual, limite excepcional, motivo, auditoria, retenção e concorrência. |
| C. Permitir com aviso | Menor fricção operacional. | Risco de excesso inadvertido; capacidade não é garantia. Definir aviso antes de somar novo grupo, em edição, em redução e sob concorrência. |

A implementação atual é mais fraca que C em alguns caminhos: aviso depende do total **anterior**, pode ser contornado pela Server Action e pode faltar em edição; não há motivo. Não mudar regra sem escolha do hotel.

Outras decisões: cinema permite inscrição repetida de mesmo apartamento/pessoa? Qual unidade de capacidade do cinema? Uma pizza sem sessão deve ser excluível e como tratar participantes e capacidade? Sessões realizadas/canceladas devem ser acessíveis e quem pode corrigir, cancelar ou excluir? Qual duração e finalidade de retenção de nomes, contatos e observações e como efetuar minimização/anonimização? Quais perfis podem aprovar exceções, editar e excluir? Política de conflito e mensagem diante de alteração simultânea? São questões pendentes, não requisitos aprovados.
