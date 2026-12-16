# H2 — Inventário e execução das migrations

Base: `600659358b5e0ee7de208ffdaa651fe95dbf4e95`. Ordem conferida pelos 30 nomes em `supabase/migrations`. O catálogo efetivo e os schemas exportados, quando disponíveis, estão em `work/h2-evidencias`. As migrations do repositório foram executadas como arquivos originais dentro de transações individuais e permaneceram intactas.

## Sequência e dependências

1. `20260404000000` — `pgcrypto`; tabela `reservations` com UUID, date, time, texto e timestamptz; slot e apartamento únicos, hora cheia, RLS e grants explícitos.
2. `20260405120000` — coluna `facility`, backfill pool, CHECK por instalação (pool/gym), substituição dos constraints de unicidade e índice por instalação/data.
3. `20260407120000` — WhatsApp textual em reservas.
4. `20260408140000` — flags booleanas de confirmação/aviso e notas.
5. `20260409000000` — nome textual do hóspede.
6. `20260410120000` — `active_stays` com UUID, token único, apartamento, checkout e criação; índice, RLS, roles.
7. `20260416120000` — `pg_cron` e job diário LGPD histórico, que alterava nome/WhatsApp. Depende de extensão carregada e do schema `extensions`.
8. `20261108000000` — `login_attempts`, tentativa por chave/data, índice, RLS e grants.
9. `20261108100000` — status/cancelamento lógico, metadados e CHECK; remove uniques anteriores e cria dois índices parciais para status ativo.
10. `20261108110000` — indicador de anonimização, conversão de sentinelas históricas para NULL, substituição do job.
11. `20261108120000` — `updated_at`, backfill e trigger; tabela `reservation_events` com FK, tipos/autor, índice, trigger, RLS e backfill de eventos criados.
12. `20261108130000` — fixa `search_path` vazio nas funções de auditoria então existentes.
13. `20261108140000` — FK `stay_id` opcional, referência a estadia com `ON DELETE SET NULL`, índice. Ausência de backfill de vínculo.
14. `20261108150000` — schema analytics, views de reservas/estadias/eventos, role `powerbi_reader` e grants/select padrão no schema.
15. `20261108160000` — job de remoção de estadias órfãs após 30 dias, depende de FK e cron.
16. `20261110100000` — limpeza irreversível de notas de registros já anonimizados, desabilita/reativa triggers durante backfill e substitui rotina.
17. `20261110200000` — `guest_rescheduled_at`, índice parcial, atualização do trigger para autoria de hóspede.
18. `20261111100000` — altera CHECK de slot da piscina para permitir a linha compartilhada das 09h.
19. `20261111180853` — `whatsapp_anonymized_at`, rotina parametrizável com execução restrita à service role e job diário; substitui política anterior; atualiza o trigger de eventos.
20. `20261112022527` — histórico em `slot_blocks`, índice único ativo e trigger de consulta em reserva; RLS e grants.
21. `20261112145112` — nome, WhatsApp e data do contato na estadia; job de limpeza após checkout.
22. `20261115121857` — `experience_sessions` e `experience_bookings`, chaves compostas, revisão UUID, checks de linhas/tipos/pax e RLS; sem FK entre sessão e inscrição.
23. `20261115131550` — update de título e horário da sessão para service role.
24. `20261116012859` — dados de pizza (preço, informações numéricas, telefone e cortesia) com backfill inicial e checks.
25. `20261116022052` — `pizza_daily_capacity`, grants e ampliação de linhas válidas para pizza.
26. `20261116124012` — `moved_pizza_days`, triggers de validade do dia, RPC `move_experience` SECURITY DEFINER com lock e execução restrita.
27. `20261116211936` — `wine_daily_capacity`, RLS e trigger; RPC passa a mover capacidade de vinho.
28. `20261116215328` — pizza pode ter sessão; trigger impede recriar sessão em dia já movido.
29. `20261116221809` — RPC `delete_experience` SECURITY DEFINER; exclusão física de sessão, inscrições e capacidade aplicável.
30. `20261116224614` — adapta checks para contato e número também em vinho externo.

## Pontos de atenção

- O PostgreSQL 17 puro com `pg_cron` PGDG instalado em binário, porém ainda ausente do banco, rejeitou a sétima migration por `pg_cron` exigir schema `pg_catalog`. A reexecução preparou a extensão no schema nativo antes das 30 migrations originais. O `IF NOT EXISTS` então preserva a extensão e o job usa `cron.job`. Esse pré-requisito é evidência do perfil PostgreSQL ensaiado. O bootstrap completo de Supabase via CLI ficou fora da comprovação por indisponibilidade do Docker.
- Compare `catalog.txt` e os dois dumps para colunas, índices, constraints e funções; compare `security-matrix.txt` para privilégios. A autorização da recepção e a validade temporal de estadias são implementadas pelas Server Actions/middleware; não são constraints gerais de `reservations`. Capacidade de experiências é informação operacional, sem constraint de soma de pessoas.
- As operações de maior impacto são substituição de constraints/índices, backfills de auditoria/anonimização, jobs de retenção/limpeza e exclusão física de experiências. Dumps de schema não contêm dados de hóspedes. Os ciclos de jobs foram disparados manualmente apenas nas fixtures, com o scheduler automático desabilitado.
