# H2.1B/C — Regressões, retenção e gates

Base original `600659358b5e0ee7de208ffdaa651fe95dbf4e95`. Candidato local composto pela migration `20261213223639_reservation_slot_interlock.sql`, mapeamento de conflitos nas Server Actions e correção de fixtures da integração. Sem commit.

## RED e GREEN

- **C04, bloqueio × criação**: RED 30/30 incompatíveis. GREEN 0/200 incompatíveis, com 100 repetições iniciadas pelo bloqueio e 100 pela criação.
- **C05, bloqueio × troca**: RED 30/30 incompatíveis. GREEN 0/200 incompatíveis, com 100 repetições iniciadas pelo bloqueio e 100 pela troca. A reserva ficou no horário anterior quando a troca perdeu.
- A execução RED usou as 30 migrations originais antes de implantar a correção. No GREEN, uma conexão mantinha a primeira operação aberta, outra enviava a concorrente e uma terceira conferia `pg_blocking_pids` antes de liberar o commit. A segunda recebeu `P0001` em todas as 400 disputas. O verificador consultou a reserva ativa e o bloqueio da chave de destino após ambas as operações. A ordem de confirmação decorreu da ordem de obtenção da chave, comprovada em ambas as direções.
- **240 repetições complementares, 30 por cenário**, sem falha, em C01/C02/C03/C06/C07/C08/C10/C12. Cobertura: criação concorrente, hóspede/recepção, limite de apartamento, desbloqueio, cancelamento, duas trocas, duplo envio e 09h compartilhado. No C06, a criação esperou o desbloqueio confirmar; o banco permitiu a criação depois da liberação.
- **11 verificações adicionais aprovadas**: horários distintos, instalações distintas, timeout e liberação após rollback, três contendores, Repeatable Read, Serializable, movimento e reativação de bloqueio, DELETE direto seguido de nova reserva, grants privados e reversão da migration. O teste de timeout confirmou `55P03`, seguido de recuperação. Snapshots antigos nos dois níveis de isolamento mais fortes receberam `40001`. C16/C17 de jornada permanecem parciais conforme H2.
- **Latência de bancada**: medição do envio concorrente ao retorno, incluindo observação do lock, commit e IPC. C04 p50 entre 12,6 e 13,4 ms e p95 entre 14,0 e 17,1 ms. C05 p50 entre 13,5 e 13,8 ms e p95 entre 15,7 e 19,7 ms. Máximo observado de 24,9 ms. Duas operações em chaves distintas concluíram enquanto a primeira transação estava aberta, em 6,0 e 6,2 ms. São tempos do harness isolado; não representam latência de produção.

## Retenção

No lote original apenas a linha cancelada informava `status`. O PostgREST trata campos ausentes de um payload heterogêneo como NULL nesse caminho do cliente, então o lote falhava na constraint NOT NULL antes das asserções. A última linha também era a única a informar `anonymized`. As três linhas ativas receberam status explícito, a linha cancelada manteve seu status e a fixture passou a fornecer `anonymized=false` por padrão, com sobrescrita para a já anonimizada. As asserções e o código de retenção foram preservados.

Os **7 testes originais de retenção passaram**, assim como os outros 3 de integração. As 10 verificações SQL complementares reconfirmaram dias 364 e 365 com WhatsApp preservado, remoção no dia 366, fallback para a data da reserva sem checkout, idempotência, nomes, apartamentos, observações, status, histórico e auditoria preservados, além da limpeza de contato na estadia. O teste de permissão da rotina na integração também passou.

## Banco e entorno dos gates

- PostgreSQL 17.12, PostgREST 13.0.4, pg_cron nativo pré-instalado, Node 22.22.0 e npm 10.9.4. SQL via socket dedicado, app de teste em loopback e nenhum acesso externo nos processos de validação. Os oito casos negativos do preflight foram repetidos independentemente do baseline H1. O checkout foi montado somente para leitura, e a execução Node recebeu uma cópia efêmera de código/dependências.
- **31/31 migrations em cada cluster**. Dumps dos schemas public, analytics, extensions e reservation_integrity iguais antes da reversão. O legado preservou quatro reservas, uma estadia, quatro eventos e um bloqueio do conjunto de fixtures. A introdução deliberada de conflito abortou a migration, contou um conflito, conservou a reserva e o bloqueio ativos e deixou o schema privado ausente. Com a fixture conflitante removida localmente, a migration passou. A reversão também manteve as contagens e restaurou o trigger original.
- **18 verificações de permissões/RLS aprovadas**, mais a verificação específica de grants da estrutura nova já contada entre as 11 adicionais. O conjunto de integração inclui testes de relação entre checkout, histórico, cancelamento e auditoria. A FK de estadia e fixtures de legado permaneceram válidas.

## Evidências e reprodução

`work/h21-evidencias/red/concurrency.jsonl` preserva o RED. `green/h21-concurrency.jsonl`, `green/concurrency.jsonl`, `green/migrations.tsv`, `green/legacy-interlock.jsonl`, matriz ACL, dumps, resultados e logs registram o GREEN. `unit-retry` contém a repetição da suíte unitária com concorrência do executor reduzida e timeout original. Scripts em `work/h21-tools`. Alinhar a coleta de artefatos a `work/h2-tools/REPRODUCAO.md`, ao digest PostgreSQL e aos checksums do pg_cron/PostgREST. Depois, executar os launchers via WSL2 com `unshare -n -m -p --fork`, usando `red` antes de introduzir a migration ou com o checkout original e `green` com as alterações candidatas. Guarde logs de execuções anteriores antes de repetir no mesmo diretório.


## Resultado dos gates

- **Parecer H2.1 APROVADA localmente.** `npx --no-install tsc --noEmit` e `npm run lint`, saídas 0. `npm run test:unit -- --maxWorkers=2`, saída 0, 264/264 em 37/37 arquivos, zero skips. Na primeira execução `npm run test:unit`, 263 passaram e um teste de calendário da recepção atingiu o timeout de 5 s. A repetição manteve esses 5 s e todos os arquivos, reduzindo apenas os workers. Logs de ambos preservados. Os avisos esperados das simulações de falha e a lacuna histórica do mock de estadia permaneceram.
- `npm run test:integration`, saída 0, 10/10, incluindo 7/7 de retenção, sem skips. Mantidas as expectativas de negócio e os defaults de produção. A contagem da suíte unitária é independente das repetições concorrentes e das verificações SQL de permissões, retenção, legado e reversão.
- Sem acesso à produção, E2E, commit, deploy ou início de H3. O build ligado ao Google Fonts e a stack Supabase completa continuam pendentes. Os bancos efêmeros, proxy e namespaces foram encerrados.
