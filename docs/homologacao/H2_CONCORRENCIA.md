# H2 — Concorrência e integridade

**REPROVADA.** Testes originais em PostgreSQL 17.12 + PostgREST 13.0.4: três casos de reservas aprovados; sete de retenção bloqueados no seed. Os complementares independentes usam duas conexões psql, com transação A aberta antes de B. Em contenção esperada, uma terceira conexão observa `pg_blocking_pids` antes de liberar o commit. Nos casos sem espera esperada, o retorno de B é recolhido com A ainda sem commit. Arquivos JSONL contêm o SQLSTATE individual, observação de concorrência e estado final. Não houve deadlocks ou timeouts nos casos contabilizados.

## Resultados individuais

- **C01** 30/30, hóspedes em mesmo slot; um vencedor e conflito de unicidade `23505`.
- **C02** 30/30, hóspede e recepção; um vencedor e `23505`.
- **C03** 30/30, mesmo apartamento em slots distintos; um vencedor e `23505`.
- **C04** 0/30, bloqueio versus criação; dois comandos bem-sucedidos e coexistência de bloqueio e reserva ativa em todas as repetições.
- **C05** 0/30, bloqueio versus troca; duas operações bem-sucedidas e coexistência indevida em todas.
- **C06** 30/30, desbloqueio ainda não commitado; concorrente vê bloqueio e recebe `P0001`, sem reserva inserida. O resultado é uma recusa conservadora, a UI precisa retentar após confirmação se previsto.
- **C07** 30/30, cancelamento versus nova reserva; uma cancelada preservada e uma ativa, depois de espera comprovada.
- **C08** 30/30, duas trocas com comparação de slot anterior; segunda afetou zero linhas, primeira persistiu.
- **C09** 1/1, edição de inscrição com revisão anterior; a edição obsoleta não aplicou. Outras alterações administrativas precisam de cobertura específica.
- **C10** 30/30, duplo envio da criação; um registro, segundo rejeitado por unicidade. Repetição da resposta/idempotência da action não foi medida.
- **C11** 1/1 observação, alteração de capacidade no vinho com cadastro concomitante; 2 pax, capacidade 1. Decisão de produto pendente.
- **C12** 30/30, dois registros para 09h compartilhado; a regra atual do banco mantém um registro ativo.
- **C13** 30/30 observação, disputa de capacidade em vinho em linhas diferentes; total 4 para capacidade 2. A capacidade não é uma constraint de ocupação.
- **C14** 30/30 em cinema, exclusão com lock concorrente; nova inscrição recusada por `23514` após exclusão, zero linhas. Pizza tem semântica distinta, com inscrição sem sessão demonstrada em verificação separada.
- **C15** 1/1, inscrições em experiências distintas, com operações sobrepostas; ambas persistiram.
- **C16** PARCIAL, consulta com relógio lógico simulado e tentativa SQL posterior. O banco aceita o vínculo expirado porque usa FK e não revalida prazo. Isso não comprova se uma action iniciada antes do checkout processa a escrita depois do vencimento.
- **C17** PARCIAL, uma transação PostgreSQL com duas escritas foi revertida por falha na segunda, sem sessão residual. Essa evidência não cobre ações que fazem mais de uma chamada HTTP sem transação única, como vínculo de contato da reserva ou configuração de capacidade/sessão.

## Correção proposta para C04/C05

O trigger de reserva consulta a tabela de bloqueios, e a action de bloqueio consulta reservas antes de gravar em outra tabela. Os índices únicos são independentes. O controle precisa serializar operações sobre a mesma instalação/data/slot, sob uma mesma transação que confira a condição antes de gravar. Avaliar chave de coordenação comum ou uma operação transacional no banco. Confirmar semântica de retry, liberação, slots distintos e histórico com os casos já preservados. Não houve alteração de implementação: os 60 resultados vermelhos são regressões reproduzíveis locais.
