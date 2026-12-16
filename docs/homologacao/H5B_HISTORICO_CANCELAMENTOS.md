# Histórico — estado parcial

Migration candidata cria cancelamento lógico de sessões e inscrições, marca horário e mantém inscrições canceladas fora da lista ativa. Identidade individual não está disponível na autenticação compartilhada; não se atribui autor fictício. Teste SQL sintético verificou cancelamento e rollback. Histórico de data e horário de sessão após transferência precisa de avaliação adicional: a transferência altera a sessão existente e não cria cópia histórica. Não há aprovação para aplicação hospedada.
