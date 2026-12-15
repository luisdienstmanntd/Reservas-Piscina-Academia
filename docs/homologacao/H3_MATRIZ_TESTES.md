# H3 — Matriz de auditoria funcional

**Diagnóstico concluído localmente. Homologação funcional pendente.** Base `600659358b5e0ee7de208ffdaa651fe95dbf4e95`. HEAD `76de4978717edb6bd083a0b4f0b353c2f825afdf`. Branch `homologacao/h21-reservation-interlock`. A classificação vale para a evidência indicada em cada cenário. [Piscina](H3_PISCINA.md) · [Academia](H3_ACADEMIA.md) · [Segurança funcional](H3_SEGURANCA_FUNCIONAL.md)

35 cenários · 19 PARCIAL · 11 APROVADO · 3 REPROVADO · 2 BLOQUEADO.

## Evidência de execução

- Cópia temporária de `src` no executor `work/h3-run`; npm offline com cache já existente e scripts de instalação desativados; Node 22.22.0, Vitest 3.2.7, TZ UTC, dois workers. Sem arquivos .env do checkout, sem credenciais herdadas de Supabase/recepção e sem proxy. O preload `no-network.cjs` recusou conexões, servidores, fetch, UDP e resoluções externas do processo Node, com resposta sintética de localhost para a inicialização do Vite. O teste de middleware substituiu fetch por mock. Essa contenção é específica do executor unitário; gate de E2E permanece aberto.
- Suíte focada de actions/libs, 156 testes existentes aprovados em 23 arquivos. Na mesma invocação, o novo spec de middleware teve cinco falhas da fixture de origem do NextRequest, ajustada para localhost e revalidada em seguida. Ver `work/h3-evidencias/focada.log` e `h3-final.log`.
- Reprodução RED com asserções normais, 10 testes verdes, quatro asserções falhando pelo comportamento esperado de três defeitos (D01 em duas instalações). Ver `work/h3-evidencias/red.log`. A execução posterior de quatro arquivos registrou 19 resultados aceitos pelo Vitest, dos quais quatro eram falhas esperadas em `it.fails`. A suíte normal preserva a baseline, e uma correção deve promover cada teste correspondente para `it`. O registro RED não implica defeito corrigido.
- Integração 10/10 e 264 Vitest são baseline anterior. As evidências de migração, cutover, retenção e PostgreSQL/PostgREST foram reutilizadas e citadas. Nenhum build, E2E, serviço de banco ou teste de integração foi iniciado na H3. A validação de dispositivo real, transporte HTTP de Server Actions e autenticação entre sessões permanece pendente.
- Reprodução no mesmo executor temporário, com variáveis sanitizadas, `TZ=UTC` e preload aplicado. Usar `node node_modules/vitest/vitest.mjs run --maxWorkers=2 src/h3-middleware.test.ts src/lib/h3-reservation-boundaries.test.ts src/components/h3-guest-booking.test.tsx src/app/recepcao/reception-dashboard.test.tsx`. Para obter o RED de um defeito, usar `it` no lugar de `it.fails` correspondente em cópia temporária.

## Cenários

- **G01 · Link emitido e abertura · PARCIAL · severidade alto.** Esperado — Token válido limpa a URL e grava cookie HTTP-only. Teste — middleware com fetch substituído + inspeção da emissão. Observado — Middleware aceita fixture e remove parâmetro; emissão gera UUID e URL na origem do painel. Evidência — stays.ts; h3-middleware.test.ts. Próximo passo — Navegador real isolado, da emissão à primeira reserva.

- **G02 · Token ausente, inválido e vencido · APROVADO · severidade alto.** Esperado — Negar e limpar cookie existente só quando inválido/vencido. Teste — middleware com fetch substituído. Observado — Negativas e expiração civil observadas. Evidência — h3-middleware.test.ts. Próximo passo — Cobrir resposta HTTP e cookies em navegador real.

- **G03 · Reutilização e reemissão · PARCIAL · severidade alto.** Esperado — Validar cada uso e ter regra explícita de reemissão. Teste — middleware simulado + estática. Observado — Mesmo token funciona no checkout; emitir outro não revoga anterior. Evidência — stays.ts; h3-middleware.test.ts. Próximo passo — Decidir validade, revogação e período de transição.

- **G04 · Apartamento e vínculo · APROVADO · severidade alto.** Esperado — Derivar apto, checkout e stay_id no servidor. Teste — unitário de action com mock. Observado — Criação grava o stay_id resolvido; balcão permanece sem vínculo. Evidência — reservations-stay.test.ts. Próximo passo — Confirmar fluxo contra API descartável.

- **G05 · Check-in e checkout · PARCIAL · severidade alto.** Esperado — Só permitir datas elegíveis da estadia. Teste — estática + relógio controlado. Observado — Hoje e checkout inclusivos; não há campo nem filtro de check-in. Evidência — stays.ts; h3-reservation-boundaries.test.ts. Próximo passo — Definir se link só deve funcionar após check-in.

- **G06 · Isolamento de consulta · PARCIAL · severidade alto.** Esperado — Não devolver identidade ou reserva de outra estadia. Teste — action mockada + estática. Observado — Resumo não devolve apartamentos; omite registro vinculado a outra estadia como próprio; linha de balcão nula permanece compartilhada por apartamento. Evidência — reservations-summary.test.ts; listMyReservations. Próximo passo — Definir titularidade do balcão e validar lista com duas sessões.

- **G07 · Isolamento de troca · PARCIAL · severidade alto.** Esperado — Recusar outro apartamento e outra estadia vinculada. Teste — action mockada + estática. Observado — Apartamento vem da sessão; stay_id divergente recebe negativa; linha sem vínculo é exceção existente. Evidência — reservations-change.test.ts. Próximo passo — Confirmar filtros com gateway e definir exceção.

- **G08 · Cancelamento pelo hóspede · APROVADO · severidade alto.** Esperado — Exigir papel administrativo conforme regra atual. Teste — action mockada. Observado — Action recusa sem sessão, sem banco; fluxo autônomo ausente. Evidência — reservations-cancel.test.ts. Próximo passo — Decidir se oferecer autocancelamento.

- **G09 · Calendário e horários disponíveis · PARCIAL · severidade médio.** Esperado — Respeitar hoje/checkout e atualidade da ocupação. Teste — unitário + estática. Observado — Gravação valida limites; resumo agregado aceita datas fora da estadia; calendário limita na UI. Evidência — validateStayAndSlot; GuestBooking. Próximo passo — Definir escopo do resumo e provar rollover da aba.

- **G10 · Criação e confirmação · PARCIAL · severidade alto.** Esperado — Criar uma reserva ativa e atualizar disponibilidade. Teste — actions mockadas + inspeção. Observado — Vínculo e conflitos cobertos; tela mostra sucesso e retorna à home. Evidência — reservations-stay.test.ts; reservations-block.test.ts. Próximo passo — Banco/API/navegador juntos.

- **G11 · Troca e confirmação · APROVADO · severidade alto.** Esperado — Trocar de forma atômica ou preservar a reserva anterior. Teste — action mockada + banco histórico. Observado — Um UPDATE com comparação do horário anterior; conflito restitui fluxo. Evidência — reservations-change.test.ts; H2.1V.1. Próximo passo — Validar UI de troca na stack isolada.

- **G12 · Duplo clique e reenvio · PARCIAL · severidade alto.** Esperado — Impedir duplicatas e informar resultado inequívoco. Teste — estática + banco histórico. Observado — Ref bloqueia dois cliques; índices protegem chaves; resposta perdida pode deixar resultado desconhecido. Evidência — GuestBooking; H2.1V.1. Próximo passo — Ensaiar retries e reconciliar o estado.

- **G13 · Perda de resposta da troca · REPROVADO · severidade médio.** Esperado — Informar resultado incerto e reconciliar. Teste — JSDOM com action substituída. Observado — Toast afirma que nada foi alterado sem a confirmação do resultado. Evidência — h3-guest-booking.test.tsx. Próximo passo — H3-D02, consultar reserva e mostrar resultado desconhecido até confirmar.

- **G14 · Atualização do hóspede · PARCIAL · severidade médio.** Esperado — Refletir concorrência e indisponibilidade. Teste — estática + suítes de conflito. Observado — Polling, foco e request ID no resumo; lookup sem conexão mantém cookie. Evidência — GuestBooking; h3-middleware.test.ts. Próximo passo — Validar atualização real com duas sessões.

- **G15 · Celular e acessibilidade · BLOQUEADO · severidade médio.** Esperado — Completar fluxo desktop e mobile. Teste — revisão responsiva + gate E2E. Observado — Classes responsivas inspecionadas; navegador e dispositivo não executados. Evidência — GuestBooking; R-001. Próximo passo — Viewport estreito, teclado, diálogo e toque.

- **R01 · Login e sessão válida/expirada · APROVADO · severidade alto.** Esperado — HMAC, rate limit e bloqueio sem sessão. Teste — testes unitários e actions mockadas. Observado — Sessão/expiração, senha sintética, sucesso e cinco falhas cobertos. Evidência — reception-session.test.ts; reservations-login.test.ts. Próximo passo — Cookie real e UX após expiração com duas abas.

- **R02 · Navegação e datas anteriores/futuras · APROVADO · severidade alto.** Esperado — Selecionar instalação e data sem cruzar chaves. Teste — JSDOM + actions mockadas. Observado — Navegação, histórico e separação da consulta verificados no nível testado. Evidência — reception-dashboard.test.tsx; reservations-history.test.ts. Próximo passo — Confirmar navegador e evitar resposta antiga.

- **R03 · Criação na recepção · PARCIAL · severidade alto.** Esperado — Exigir sessão e validar apartamento, nome, WhatsApp e observações. Teste — testes mockados e inspeção. Observado — Fluxo, campos e validações cobertos; nenhuma gravação real H3. Evidência — reservations-hardening.test.ts; reservations-phone.test.ts; dashboard. Próximo passo — Confirmar grade e storage após reload isolado.

- **R04 · Alteração administrativa · PARCIAL · severidade médio.** Esperado — Editar cadastro com sessão e trilha. Teste — actions mockadas + estática. Observado — Nome/WhatsApp/observações editáveis; mudança de data/slot pela recepção ausente. Evidência — reservations-history.test.ts; reservations-notes.test.ts; reservations-phone.test.ts. Próximo passo — Decidir se mover horário/data é requisito.

- **R05 · Cancelar e consultar histórico · APROVADO · severidade alto.** Esperado — Cancelar por UPDATE, preservar metadados e liberar disponibilidade. Teste — actions mockadas + banco histórico. Observado — UPDATE de registro ativo e papel reception; canceladas aparecem em dia passado. Evidência — reservations-cancel.test.ts; reservations-history.test.ts. Próximo passo — Confirmar tela de histórico e recadastro após reload.

- **R06 · Bloqueio e desbloqueio · APROVADO · severidade alto.** Esperado — Exigir sessão, impedir conflito e liberar sem excluir. Teste — actions mockadas + banco histórico. Observado — Negativa sem sessão; bloqueio vigente e liberação lógica cobertos. Evidência — reservations-block.test.ts; H2.1V.1. Próximo passo — Revalidar comunicação UI/DB após correções.

- **R07 · Gerar acesso · PARCIAL · severidade alto.** Esperado — Sessão e apartamento válidos, checkout até 90 dias. Teste — estática + suites mockadas. Observado — Modal e rejeição de checkout excessivo exercitados; rota e geração integradas pendentes. Evidência — reception-dashboard.test.tsx; reservations-hardening.test.ts. Próximo passo — E2E de emissão, cópia e uso.

- **R08 · Permissões administrativas · PARCIAL · severidade alto.** Esperado — Validar sessão em toda rota de mutação/consulta privilegiada. Teste — inspeção de exports + testes de negação com mocks. Observado — Guardas presentes em todos os exports centrais inspecionados; cancelamento/edições/bloqueio/consultas têm cobertura representativa. Evidência — reservations.ts; stays.ts; suíte focada. Próximo passo — Cobrir chamada transportada com sessão ausente, expirada e sessão de hóspede.

- **R09 · Resposta fora de ordem · REPROVADO · severidade alto.** Esperado — Apenas a consulta atual pode preencher a grade. Teste — JSDOM com promessa controlada. Observado — Bloqueio 13h da piscina substitui 08h da academia após alternar. Evidência — reception-dashboard.test.tsx. Próximo passo — H3-D03, proteger por geração/chave e desabilitar ação sobre grade desatualizada.

- **R10 · Recarregar, erro e confirmação · PARCIAL · severidade médio.** Esperado — Mostrar estado persistido e mensagens corretas. Teste — inspeção + mocks. Observado — Sucesso e falha tratados; falha do resumo pode deixar/zerar cache conforme origem; reload completo não demonstrado. Evidência — ReceptionDashboard. Próximo passo — Teste de reload e distinção de indisponibilidade.

- **P01 · Exclusivos, 09h e capacidade · APROVADO · severidade alto.** Esperado — Doze exclusivos, registro de 09h só na recepção; limite já implementado. Teste — unitário + estática. Observado — Grade e recusa do hóspede confirmadas; registro único por slot, sem inferir lotação física. Evidência — reservation-slot-validation.test.ts; productlog. Próximo passo — Decidir fim da janela do lançamento 09h.

- **P02 · Concorrência e ocupação · PARCIAL · severidade alto.** Esperado — Evitar ocupação incompatível e respeitar limite do apartamento. Teste — evidência PostgreSQL histórica + actions mockadas. Observado — 400 disputas C04/C05, sem incompatibilidades, e cenários direcionados; H3 não repete. Evidência — H2_1V1_CORRECAO_CUTOVER.md. Próximo passo — Aceite UI e gateway no candidato de correção.

- **A01 · Slots 00h–23h e limite · APROVADO · severidade alto.** Esperado — 24 slots exclusivos, uma reserva por apartamento/dia na instalação. Teste — unitário com relógio + evidência anterior. Observado — Fronteira 00h/01h e 23h aceitos na grade; isolamento por chave de instalação. Evidência — h3-reservation-boundaries.test.ts; H2.1V.1. Próximo passo — Aceite de simultaneidade visível em duas sessões.

- **A02 · Troca, cancelamento, bloqueio e independência · PARCIAL · severidade alto.** Esperado — Liberar disponibilidade sem interferir com piscina. Teste — actions mockadas + banco histórico. Observado — Lógica partilhada e chave de instalação verificadas; jornada integrada ausente. Evidência — reservations-block/change/cancel.test.ts; H2.1V.1. Próximo passo — Executar recadastro e reload em ambas as instalações no E2E.

- **T01 · Data inválida, passada e além do checkout · APROVADO · severidade alto.** Esperado — Rejeitar calendário inexistente e datas fora da janela de escrita. Teste — unitários e actions mockadas. Observado — Rejeição observada para escrita; leitura agregada ponderada em G09. Evidência — reservations-hardening.test.ts; reservation-slot-validation.test.ts. Próximo passo — Provar contrato em transporte real.

- **T02 · Hora manipulada · REPROVADO · severidade médio.** Esperado — Validar integralmente o formato antes de normalizar. Teste — unitário com relógio controlado. Observado — Dois horários de formato malformado viram horários válidos. Evidência — h3-reservation-boundaries.test.ts. Próximo passo — H3-D01, restringir gramática preservando abreviações aceitas.

- **T03 · Agora, passado e meia-noite · PARCIAL · severidade alto.** Esperado — Aplicar São Paulo e fechar no limite exato previsto. Teste — relógio controlado em UTC + estática. Observado — Virada civil e academia verificadas; exceção documentada em 00h da piscina e calendário inicial memoizado na UI. Evidência — hotel-time.test.ts; h3-reservation-boundaries.test.ts. Próximo passo — Decidir a noite da piscina; testar aba aberta e relógio do dispositivo divergente.

- **T04 · Diferença navegador/servidor · PARCIAL · severidade médio.** Esperado — Horário do servidor deve reger disponibilidade. Teste — actions mockadas + inspeção. Observado — Resumo devolve serverNowMs; calendário inicial ainda usa relógio local. Evidência — reservations-summary.test.ts; GuestBooking. Próximo passo — Testar datas com dois fusos e relógio deslocado.

- **H01 · Auditoria e retenção · PARCIAL · severidade alto.** Esperado — Manter linha cancelada, dados permitidos e trilha. Teste — mock de cancelamento + SQL/integr. históricos. Observado — Cancelamento de status; trilha e limpeza registradas em H2; integração histórica 10/10. Evidência — H2_RETENCAO.md; H2_1V1_CORRECAO_CUTOVER.md. Próximo passo — Confirmar listagem e metadados em operação ponta a ponta.

- **E01 · Isolamento de navegador/Next/API · BLOQUEADO · severidade alto.** Esperado — Comprovar contenção dos três antes de E2E. Teste — gate de ambiente. Observado — A contenção de processo dos unitários não vale para os três serviços; nenhum E2E iniciado. Evidência — R-001; H1_ISOLAMENTO.md. Próximo passo — Executor descartável verificado e fixture sem credencial histórica.

## Correções propostas, em ordem

1. **H3-D03, alta.** Descartar resposta de grade que perdeu sua geração/chave; impedir que linhas de uma consulta anterior fiquem acionáveis em outra aba/data. Aceite com trocas rápidas de data e instalação, polling/foco e resposta atrasada após expiração. Converter o teste de regressão para falha normal após a correção.
2. **H3-D02, média.** Quando a resposta de troca se perder, informar confirmação pendente e consultar o estado persistido antes de propor novo envio. Aceite com confirmação perdida após escrita e falha anterior à escrita; nenhuma mensagem de resultado definitivo sem evidência.
3. **H3-D01, média.** Validar o formato inteiro antes da normalização e preservar formatos abreviados legítimos já testados. Aceite nas duas instalações, nas actions de criação/troca/bloqueio e na comparação do horário vigente.
4. **Gate de autorização e produto.** Decidir titularidade da reserva de balcão, sobreposição de links, limite temporal do resumo, validade e revogação, cancelamento pelo hóspede, alterações administrativas e janelas 00h/09h de piscina. Cobrir duas estadias reais sintéticas, duas instalações, mobile e erros em stack descartável, após validar contenção de navegador, Next e banco. [Segurança funcional](H3_SEGURANCA_FUNCIONAL.md)

Próximo checkpoint proposto: H3.1 de correções funcionais restritas a D03, D02 e D01 mediante autorização. Reavaliar o escopo se as decisões de negócio exigirem alterações distintas. H4 e publicação continuam pendentes.
