# H2.1V.1 — Correção e revalidação do cutover

**Parecer: APROVADA no ambiente descartável ensaiado.** A candidata corrigida passou nos seis cenários anteriormente reprovados, nas 17 verificações de cutover, na atualização de legado e nos gates obrigatórios. **Stack Supabase completo: BLOQUEADO** pela indisponibilidade já registrada do Docker. Não houve homologação integral nem autorização de publicação.

Base `600659358b5e0ee7de208ffdaa651fe95dbf4e95`, branch `homologacao/h21-reservation-interlock`. Única alteração funcional desta etapa: `supabase/migrations/20261213223639_reservation_slot_interlock.sql`, ainda não publicada. As 30 migrations originais, as experiências, Server Actions, fixtures e asserções existentes foram preservadas.

## Causa, RED e desenho

O mecanismo de coordenação anterior nascia vazio. Nas seis provas RED, a conexão adquiriu snapshot em `active_stays` antes de uma escrita legada na tabela oposta e antes da instalação. Como ela ainda não havia tocado as tabelas alvo, o DDL conseguiu concluir. Em RR e Serializable, o primeiro UPSERT na coordenação encontrou uma chave inexistente, e a consulta seguinte continuou lendo o snapshot antigo. As seis escritas e commits retornaram `00000` e terminaram com reserva ativa e bloqueio vigente no destino, `1|1|0`. Os casos foram criação após bloqueio, bloqueio após criação e troca após bloqueio, em ambos os níveis.

A correção pré-carrega a união das chaves ativas **na mesma transação da migration**, ainda sob `SHARE ROW EXCLUSIVE` nas duas tabelas. O UPSERT de uma sessão com snapshot fixo anterior agora disputa uma versão já existente, posterior ao snapshot. O PostgreSQL aborta a escrita com `40001` em vez de permitir a validação em visão obsoleta. Em Read Committed o UPSERT pode prosseguir, mas a leitura posterior vê o conflito e retorna `P0001`. Uma chave realmente vazia continua utilizável; esse caso foi ensaiado em RR e Serializable. [Isolamento transacional no PostgreSQL 17](https://www.postgresql.org/docs/17/transaction-iso.html)

- **Chave e abrangência.** Os tipos e valores são os mesmos do trigger: instalação textual, data civil da reserva/bloqueio e hora local do início. Não há hash ou conversão de fuso. A consulta alcança piscina e academia, 09h compartilhado, slots exclusivos e qualquer data ativa, passada ou futura. Cancelados e bloqueios liberados ficam fora. O `UNION` deduplica a estrutura de coordenação; não consolida registros operacionais. Checks e índices de domínio ficam intactos. Se reserva ativa e bloqueio vigente já coexistirem, a pré-condição anterior aborta a migration antes da pré-carga.
- **Lock e atomicidade.** A ordem de aquisição das tabelas e a ordenação das chaves por instalação/data/hora foram preservadas. O INSERT ocorre antes da troca de triggers e não é visível até o COMMIT. A coordenação nasce vazia e as tabelas-fonte ficam protegidas contra escrita; a carga não disputa linhas pré-existentes da tabela privada. O último upgrade para AccessExclusiveLock ainda pode segurar leituras. A política de drenagem e janela continua obrigatória.
- **Alternativas.** Drenagem isolada reduz o risco operacional, mas não protege a garantia do banco se uma sessão escapar da drenagem. Um mutex global adicionaria serialização também para instalações e horários independentes. Pré-carregar também chaves inativas acrescentaria custo e abortos sem necessidade. A pré-carga das chaves ocupadas reutiliza o mecanismo e não cria regra de precedência ou nova tabela.
- **Dados e segurança.** O INSERT só toca a tabela de coordenação. Fixtures com mesmo horário em duas instalações, 09h de piscina, cancelados repetidos e bloqueios liberados repetidos deram exatamente quatro chaves esperadas. Hashes e contagens de reserva, bloqueio e eventos coincidiram antes e depois, inclusive no ensaio de volume. RLS, SECURITY DEFINER, search_path e grants permaneceram iguais; papéis da API continuaram sem acesso direto à estrutura privada.

## Diff e rastreabilidade

SHA-256 anterior `D73AFC78CF9AF437A64E7AB16E1BC7B7E2978B7BD7D65612752D8B92BC21B467`. SHA-256 corrigido `2ECE43D855B3698C3C1DBF521DC39293BD93E012694650FE384FC08BB419376B`. O arquivo anterior foi arquivado em `work/h21v1-evidencias/red/migration-before.sql` antes do RED. O diff só adiciona 13 linhas após a criação e restrição da tabela privada, antes de criar a função.

```diff
+-- Seed the mutex for all occupancy inherited from the old schema. A transaction
+-- with a pre-migration snapshot must conflict with this newer row version
+-- before checking the opposite table. Both source tables are write-locked.
+INSERT INTO reservation_integrity.slot_locks (facility, day, slot_start)
+SELECT facility, reservation_date, slot_start
+FROM public.reservations
+WHERE status = 'active'
+UNION
+SELECT facility, block_date, slot_start
+FROM public.slot_blocks
+WHERE released_at IS NULL
+ORDER BY 1, 2, 3;
+
```

## Matriz GREEN — 17 verificações e suas repetições

A contagem de estado final usa **reserva ativa no destino | bloqueio vigente | reserva ativa na origem**. Os casos 4–9 foram repetidos 30 vezes cada. O conjunto histórico de 17 casos resultou em 191 execuções, além de 16 casos complementares de estrutura, chave vazia, volume e contenção.

1. **Read Committed, criação após bloqueio:** `P0001`, `0|1|0`.
2. **Read Committed, bloqueio após criação:** `P0001`, `1|0|0`.
3. **Read Committed, troca após bloqueio:** `P0001`, `0|1|1`.
4. **RR, criação após bloqueio:** 30 vezes `40001`, `0|1|0`.
5. **RR, bloqueio após criação:** 30 vezes `40001`, `1|0|0`.
6. **RR, troca após bloqueio:** 30 vezes `40001`, `0|1|1`.
7. **Serializable, criação após bloqueio:** 30 vezes `40001`, `0|1|0`.
8. **Serializable, bloqueio após criação:** 30 vezes `40001`, `1|0|0`.
9. **Serializable, troca após bloqueio:** 30 vezes `40001`, `0|1|1`.
10. **RR iniciado antes, primeiro snapshot depois da migration:** `P0001`, `0|1|0`.
11. **Reserva legada em andamento:** DDL aguardou ShareRowExclusiveLock em reservations; reserva confirmou, instalação concluiu e bloqueio posterior foi recusado. `1|0|0`.
12. **Bloqueio legado em andamento:** espera em slot_blocks; bloqueio confirmou, instalação concluiu e reserva posterior foi recusada. `0|1|0`.
13. **DDL esperando leitor:** espera AccessExclusiveLock em reservations, com novo leitor e escritor na fila. Depois de liberar a leitura antiga, a nova leitura concluiu e a escrita foi recusada por `P0001`. `0|1|0`.
14. **Timeout no lock inicial:** `55P03` após 957 ms com limite de 950 ms; objetos antigos intactos, `1|0|0`.
15. **Timeout na escalada para AccessExclusiveLock:** `55P03` após 965 ms; sem tabela, função ou triggers novos, `1|0|0`.
16. **Falha injetada imediatamente antes do commit:** `22012`, rollback completo, `0|1|0`; nova aplicação sem injeção concluiu.
17. **Reversão pós-instalação:** removeu a coordenação, restaurou o trigger antigo e preservou `1|0|0`. A reversão volta a expor a corrida original, portanto não autoriza reabertura de mutações.

**Balanço:** 180 rejeições por serialização nos seis cenários que falhavam, zero estados incompatíveis e zero falhas inesperadas nas 207 linhas de evidência. Os dois timeouts de lock e a falha `22012` foram intencionais. As duas experiências com snapshot antigo e chave realmente vazia confirmaram normalmente. O primeiro snapshot anterior foi obtido sobre tabela alheia à proteção; transações que já tinham locks conflitantes nas tabelas-alvo foram cobertas separadamente.

## Regressão, migrações e gates

- **C04 e C05**, 200 casos por cenário, 100 por ordem. Zero incompatibilidades nas 400 disputas, com espera observada por PID. As 240 repetições complementares (30 cada em C01/C02/C03/C06/C07/C08/C10/C12) passaram. Incluem apartamento, cancelamento, troca, bloqueio, desbloqueio e a unicidade da linha compartilhada. Quatro ensaios direcionados adicionais pela dupla de operações reserva/bloqueio, nas duas ordens, passaram em academia às 08h e piscina compartilhada às 09h: todos com espera comprovada, P0001 e apenas o vencedor no estado final. Onze verificações auxiliares passaram, inclusive recursos distintos, três concorrentes, timeout com recuperação, rollback, dois níveis fortes, mudança de bloqueio e grants. O runner permanente passou nas quatro ordens, código 0, e preservou as sentinelas após remover suas fixtures.
- **Instalação limpa 31/31 e legado 31/31.** Schemas finais iguais. Detecção de conflito preexistente explicitamente ensaiada: a migration informou 1 conflito e preservou reserva, bloqueio e ausência do schema novo. Depois de limpar apenas a fixture conflitante autorizada, as contagens do legado permaneceram 4 reservas, 1 estadia, 4 eventos e 1 bloqueio. A reversão manteve as contagens. As 18 verificações de permissões passaram, além do teste específico de grants privados.
- **TypeScript, ESLint e Vitest** com saída 0. Vitest completo: **264/264 em 37 arquivos**, 0 skips; dois workers, com asserções e timeout original. **Integração 10/10** em PostgreSQL 17.12 e PostgREST 13.0.4, com bootstrap local de pg_cron, sem Supabase Auth ou stack completo. Dez verificações SQL de retenção adicionais passaram. Nenhuma suite de experiências foi alterada.

## Volume, tempo e contenção

Três amostras por combinação, 34 chaves diárias entre academia, piscina e bloqueios. Duração do processo psql para a migration inteira, inclui conexão, locks e DDL; clusters temporários em RAM, sem carga de produção. O volume de 90 dias gerou 3.060 chaves (304 KiB, tabela e índice); antes 50/55/62 ms e depois 50/54/66 ms. O de 730 dias gerou 24.820 chaves (2.105.344 bytes, cerca de 2,01 MiB); antes 16/17/19 ms e depois 73/73/82 ms. As relações vazias ocupavam 16 KiB. A ordem de execução e aquecimento do cache podem influir; as medições não predizem tempo ou espaço de produção e não medem WAL nem bloat.

Em teste instrumentado, a migration foi pausada **após a pré-carga e antes da criação da função/triggers**. Leitura de bloqueios concluiu, não viu objetos não confirmados e uma nova escrita em reservations esperou por RowExclusiveLock. Depois de liberar a pausa, a migration confirmou e o escritor recebeu `P0001`. A pausa controlada é parte do harness; o SQL arquivado da candidata não contém instrumentação. Na etapa de upgrade para AccessExclusiveLock, houve fila de leitura e escrita com janela de 290 ms, incluindo espera deliberada. Custo residual: leitura/união dos dois conjuntos ativos (sort/hash conforme plano), escrita e WAL proporcionais ao volume e extensão da janela de bloqueio das escritas. Chaves permanecem e crescem por novos horários tocados; acompanhar cardinalidade, tamanho de relação, autovacuum e contenção.

## Continuidade e publicação

O [procedimento de implantação](H2_1V_CUTOVER.md) continua exigindo backup com restauração comprovada, pausa de novas mutações, drenagem completa das transações, triagem de legado, limites explícitos de lock/statement, aplicação transacional, verificação, monitoramento e reabertura controlada. Se reverter SQL, **manter as mutações pausadas** até instalar e verificar proteção substituta. O Docker local continua bloqueado conforme H2.1V, sem rediagnóstico, instalação ou reparo. [Proposta de CI descartável e infraestrutura](H2_1V_INFRAESTRUTURA.md).

Evidências preservadas em `work/h21v1-evidencias` (RED, GREEN, catálogos, logs, hashes e performance), scripts isolados em `work/h21v1-tools`. São fora do pacote de publicação. Os candidatos funcionais continuam migration, mensagens das Server Actions, fixture de retenção, testes permanentes e documentação; o único diff funcional incremental H2.1V.1 é o INSERT de pré-carga. Um PR em rascunho deve destacar o RED/GREEN, limite do stack e o plano de implantação/reversão. Exige autorização explícita para commit, push da branch e abertura do PR no destino confirmado. Sem acesso a produção, dados ou credenciais reais, sem deploy e sem início de H3. Os quatro checkouts preexistentes permaneceram intocados.
