# Integridade transacional entre reservas e bloqueios

## Problema e solução

Uma reserva ativa e um bloqueio vigente para a mesma instalação, data e hora podiam confirmar em tabelas diferentes. O trigger anterior lia somente o estado visível das reservas ou bloqueios, sem coordenar as duas escritas. A migration incremental introduz uma chave privada compartilhada `(facility, day, slot_start)` e triggers nas duas tabelas. Cada mudança relevante escreve nessa chave antes de verificar a tabela oposta. A ordenação é consistente quando uma alteração toca a chave antiga e a nova. Os locks duram até o fim da transação. O servidor traduz as duas condições de conflito do banco para as mensagens existentes.

No cutover, uma sessão que adquiriu snapshot antes da instalação ainda podia escrever se a chave de coordenação nascesse vazia. A candidata atual pré-carrega, na transação de instalação, a união das chaves de reservas ativas e bloqueios vigentes. Se um snapshot REPEATABLE READ ou SERIALIZABLE anterior não enxergar a versão criada pela pré-carga, a disputa no UPSERT é rejeitada por serialização. Em READ COMMITTED, a checagem vê o conflito e recusa a operação. Não há ajuste de capacidade, exclusão do histórico nem alteração de regras de horários ou experiências.

## Migration e evidências

- Base auditada `600659358b5e0ee7de208ffdaa651fe95dbf4e95`. Nova migration `20261213223639_reservation_slot_interlock.sql`. SHA-256 da candidata corrigida `2ECE43D855B3698C3C1DBF521DC39293BD93E012694650FE384FC08BB419376B`. As 30 migrations anteriores permanecem intactas.
- **Concorrência depois da instalação.** C04 e C05 reproduziram a coexistência indevida em 30/30 por cenário antes da correção. Com a candidata, cada cenário teve 0/200 incompatibilidades, 100 repetições por ordem. Outras 240 disputas passaram. O runner permanente verificou as quatro ordens e rejeitou todas no esquema original por estado final incompatível.
- **Cutover.** A candidata anterior permitia seis conflitos com snapshots anteriores. A versão pré-carregada recusou as 180 repetições correspondentes com `40001`. A matriz de 17 casos cobriu as três isolações, filas do DDL, timeout, falha tardia e reversão. Nenhum estado incompatível foi observado no GREEN.
- **Legado e testes.** Instalação limpa e atualização de legado 31/31, schemas iguais, registros operacionais preservados. Uma incompatibilidade legada deliberada impediu a instalação e preservou os dados. TypeScript, ESLint, Vitest 264/264 e integração 10/10 passaram na validação da candidata, que usou PostgreSQL 17.12 e PostgREST 13.0.4 descartáveis. Os sete casos de retenção mantiveram as asserções; a fixture ao inserir em lote passou a indicar os valores que antes recebiam NULL.
- **Limite.** O stack Supabase completo, incluindo bootstrap pela CLI e autorização via API com os papéis reais do stack, ainda aguarda homologação. A evidência PostgreSQL/PostgREST isolada tem escopo próprio. O runner permanente SQL não substitui o teste da API.

## Cutover futuro

1. Fixar o SHA, conferir o hash da migration, validar instalação/reversão no stack descartável e comprovar restauração do backup em ambiente compatível. Definir responsáveis, janela, limites de lock e statement e critérios de abortar. Confirmar ambiente, proteção contra previews não autorizados e a ordem entre schema e aplicação.
2. Pausar writes por todas as entradas, inclusive jobs e pools, e drenar transações anteriores, leitores que possam bloquear DDL e transações preparadas. Inspecionar o legado com a [consulta somente leitura](H2_1R_CONFLITOS_LEGADOS.sql) após autorização específica. Se houver conflito, resolver a chave com a operação antes de aplicar. A migration aborta ao encontrar conflito e não cancela nem apaga registros.
3. Aplicar a migration na conexão autorizada e em uma transação, com limites explícitos. A pré-carga escreve uma linha privada por chave ocupada; o DDL pode aguardar lock exclusivo e enfileirar leituras e escritas. Verificar o commit, os dois triggers novos, a ausência do trigger anterior, a estrutura privada, os grants e o zero de conflitos antes de liberar o tráfego. Manter as mutações pausadas se qualquer gate falhar.
4. Reabrir de modo controlado, monitorar espera de locks, erros `P0001`, `40001`, `55P03` e `40P01`, volume da coordenação, WAL e autovacuum e conferir os fluxos autorizados de criar, trocar, bloquear, liberar e cancelar. Lotes com ordem arbitrária ainda podem sofrer deadlock e exigir nova tentativa da transação inteira. Tempos de bancada não estimam a janela de produção.

## Reversão e critérios antes do merge

Se a aplicação precisar ser revertida, em geral preserve a proteção no banco e reverta só o aplicativo, aceitando mensagens genéricas nas disputas. A reversão SQL ensaiada adquire lock de tabela, retira os dois triggers novos, restaura o trigger anterior e remove apenas a estrutura auxiliar. Ela reabre a corrida original. Se for inevitável, manter as mutações pausadas, confirmar integridade e instalar proteção equivalente antes de reabri-las. Uma falha dentro da migration deve abortar a transação e ser acompanhada de verificação dos objetos finais.

- [ ] Homologar a stack Supabase completa com API, integração, RLS e `anon`, `authenticated` e `service_role`.
- [ ] Revalidar o cutover no perfil de publicação, o runner permanente e os fluxos de autorização de hóspede/recepção.
- [ ] Comprovar que a branch e o PR não acionam produção ou previews, e revisar a proteção da main.
- [ ] Obter aprovação para janela, backup, rollback e operação. Preservar as pendências de LGPD, experiências, credencial histórica e build em trilhas próprias.
