# H5.B — checkpoint intermediário (WIP)

Base `600659358b5e0ee7de208ffdaa651fe95dbf4e95`, branch `homologacao/h5-experiencias-coletivas`. A H5.A anterior permanece não versionada e preservada. HEAD da recepção não disponível. 30 migrations originais; sem commit, push, merge ou produção.

## H5.B.0 — Inventário inicial

- Ações compartilhadas exclusivamente entre experiências: `src/app/actions/experiences.ts`; interface `src/app/recepcao/experience-sheet.tsx`; tipos e constantes `src/lib/experiences.ts`. Testes H5.A preexistentes e `experiences.test.ts`, `experience-sheet.test.tsx`.
- Tabelas: `experience_sessions`, `experience_bookings`, `pizza_daily_capacity`, `wine_daily_capacity`, `moved_pizza_days`. Chaves `(experience,day)` e `(experience,day,line)`; revisão UUID. Gatilhos de dia e RPCs `move_experience`, `delete_experience`. Exclusões físicas na action `deleteExperienceBooking` e RPC `delete_experience`. Não há FK direta entre sessão e inscrição. A estrutura de cinco linhas de cinema é o modelo atual por inscrição, sem campo de quantidade de pessoas; identidade não é única.
- Proposta preliminar: status e histórico das experiências, operações transacionais no banco, limite do cinema por linha ativa, tratamento de capacidade informativa em vinho/pizza. Reabertura de dia cancelado não está clara e exige decisão; não assumir política. Nova migration incremental independente da H2.1, caso a implementação prossiga.
- Sobreposição potencial H3.1: autenticação, Server Actions, componentes de recepção e migrations; não alterar piscina/academia por conveniência. Arquivos originais da recepção e migration H2.1 indisponíveis. Necessária reconciliação futura e nova validação.
- Próximo passo: preparar testes RED de capacidade e confirmar sandbox de execução; nenhum teste desta etapa ainda executado.

## Checkpoint de progresso

- H5.B.1: regressões de capacidade em Docker sem rede: RED 14/14 antes da alteração; GREEN 14/14 após alteração da Server Action. Componente: 2/2 para capacidade indisponível. Falha ou valor inválido agora é distinguido da ausência legítima, sem apresentar 12 como confirmado; vinho e pizza não são bloqueados por capacidade indisponível. Testes anteriores adaptados à nova expectativa aprovada.
- H5.B.2: função de projeção: RED por módulo ausente; GREEN 6/6. Interface em andamento com projeção informativa e recarga após gravação; cancelamentos lógicos e concorrência real ainda não implementados.
- H5.B.3/.4: teste SQL RED em PostgreSQL 16 descartável, sem rede/portas/mounts, após nove migrations existentes de experiências; falhou na ausência da coluna de capacidade de cinema. Nenhuma nova migration foi criada ou aplicada; histórico/cancelamento lógico ainda não implementados. Não declarar aceite H5.B.
- Suíte de 300 testes passou antes da última edição da interface; não é gate final. TypeScript passou antes da última edição da interface; precisa ser repetido. Testes SQL e demais cenários ainda não concluídos.

## Checkpoint posterior — H5.B incompleta

A seção inicial é histórica: a migration candidata local foi criada e aplicada apenas em PostgreSQL descartável. Não houve aplicação hospedada. A implementação e a validação estão PARCIAIS; não aprovar nem publicar.

- 300/300 testes Vitest e TypeScript aprovados; lint geral reprovado em script não versionado da H5.A; lint restrito aos arquivos H5.B aprovado. git diff --check aprovado.
- Cinco cenários de concorrência de cinema em 30/30 repetições cada: última vaga, redução, cancelamento de inscrição, cancelamento de sessão e edição, com espera advisory observada. Sessões diferentes apenas um ensaio.
- Cancelamento de pizza sem sessão, repetição e rollback testados em SQL sintético. Corrigida regressão de transferência que retornava false após mudar data, com RED observado e GREEN em h5b-move-rollback.sql.
- Pendências críticas: integridade do histórico de sessão transferida, reconciliação da ocupação após cancelamento, validação de autorização e escritas diretas, cobertura integral da matriz de pizza e concorrência entre sessões independentes. Reabertura de dia cancelado requer decisão; bloqueio provisório do candidato não deve ser tratado como regra aprovada.
- Não foi verificado E2E, build, CI ou banco hospedado. H2.1–H3.1 continuam indisponíveis; a integração é pendente. 30 migrations originais preservadas.
- Próxima ação exata: revisar e corrigir o risco de perda de contexto histórico na transferência, completar testes de segurança e concorrência, decidir reabertura e então executar todos os gates antes de qualquer aceite.

H5.B.1 posterior: ver H5B1_RELATORIO_FINAL.md. Este registro H5.B conserva o resultado histórico; não representa aceite integrado.
