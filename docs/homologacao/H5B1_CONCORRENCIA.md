# Concorrência

Sob READ COMMITTED, dois grupos disputaram capacidade em 30/30 ensaios com espera advisory observada, sem excesso; 30/30 sessões independentes progrediram com transação vizinha aberta. Um teste REPEATABLE READ revelou RED: 4 pessoas para capacidade 3 com snapshot antigo; após controle de versão por dia a transação desatualizada recebeu erro de serialização e restaram 2/3 (GREEN, um ensaio). Demais cenários de 30 repetições da H5.B usam a implementação anterior e não substituem reexecução para D09. Cutover e a matriz concorrente completa permanecem pendentes.

Ensaio adicional de cutover, PostgreSQL sintético: transação REPEATABLE READ com snapshot anterior à migration, sem acesso prévio às tabelas da experiência, tentou inserir após aplicação transacional da migration e recebeu erro de serialização. Um cenário; não prova todas as ordens, níveis ou reversão do cutover. Script: tests/auditoria/h5b1-cutover-snapshot.py.

Outro ensaio isolado observou a migration esperar lock enquanto uma transação mantinha leitura em tabela de experiência; após o commit, a migration transacional concluiu. Um cenário, sem generalizar para todas as ordens. Script: tests/auditoria/h5b1-cutover-lock.py.

Retomada 15/12: redução, cancelamento individual, cancelamento de sessão e edição de pax, 30/30 por cenário com espera advisory observada. O ensaio de cancelamento individual foi feito por UPDATE privilegiado sintético; não substitui teste concorrente da RPC em toda a cadeia. REPEATABLE READ: 30/30 snapshots antigos rejeitados, capacidade preservada. Vinho e pizza: um ensaio cada de duas inscrições, cancelamento contra inscrição, reabertura contra cancelamento e transferência contra inscrição.

A transferência concorrente revelou RED no vinho: o trigger legado consultava antes de esperar a trava, permitindo que uma inscrição permanecesse na data antiga. A validação foi refeita após a trava para vinho e para o marcador de transferência da pizza; os dois cenários passaram. Regressão: tests/auditoria/h5b1-wine-pizza-races.py, requer banco sintético preparado e datas livres.

Cancelamento individual via h5b_cancel_booking, SET ROLE service_role e nova inscrição concorrente: 30/30, espera observada e estado final conferido em Supabase PostgreSQL descartável. Os testes de Server Action e interface utilizam mocks; a cadeia pela Data API e browser real permanece para homologação integrada.
