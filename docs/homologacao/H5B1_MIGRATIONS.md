# Migrations

As 30 migrations originais permanecem sem diff. Candidata local 20261214183804_h5b_experience_history_capacity.sql: versão anterior preservada no pacote parcial, SHA-256 5add7fccd5495912e67af4bb0e7caea7bce0a73e19cfad727c60b15406e4582e. Nova versão candidata ensaiada em PostgreSQL isolado após nove migrations das experiências; não representa replay integral das 30 migrations nem validação Supabase. Ensaio sintético legado preservou pax desconhecido. Cutover, recuperação e reconciliação H2.1–H3.1 permanecem pendentes antes de qualquer implantação.

SHA-256 candidato após D08–D10 e controle de snapshot: `13a1ec9a75d18807002133fd9bc0c7358d36a262f0d97c8306f7413155a8fc62`.

Atualização posterior: a versão candidata com revalidação após espera da trava possui SHA-256 `73875c6c477c89876b87fc9e6fa67ebaa740d72a740cbe78ca3a447dc6962c0f`; a versão de hash anterior permanece histórica. Replay de nove migrations das experiências mais candidata e oito regressões SQL passaram em PostgreSQL descartável.

## Replay e recuperação locais

As 30 migrations originais e a candidata foram aplicadas em ordem e transações individuais em Supabase PostgreSQL 17 descartável sem rede; nove regressões SQL passaram. Em outra instância, as 30 foram seguidas de fixture legada sintética com pax nulo e da candidata; a linha foi preservada e nova inscrição recusada. Um erro induzido no final da migration reverteu a transação e preservou a linha legada em PostgreSQL descartável.

Um dump do schema public foi restaurado em outra instância sintética; contagens e hashes de inscrições e eventos conferiram. A primeira restauração integral de ACLs padrão falhou por permissões administrativas; o ensaio bem-sucedido excluiu schema public preexistente e ACLs padrão. Não comprova recuperação integral de Supabase, cron, Auth ou infraestrutura. Rollback após uso real não deve ser presumido seguro: suspender mutações e preservar backup/histórico até haver proteção equivalente e plano autorizado.

SHA-256 final da candidata após restrição dos grants padrão: `70e1417764bd25d00c0190ada1be3a938b8eb2dfe02d5d381a9e6d16dd32278f`.
