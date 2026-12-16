# H3.1D — Isolamento entre estadias

Atualizado em 14/12/2026. Investigação estática do código e dos testes locais autorizada como complemento à H3.1. Nenhum código funcional foi alterado nesta investigação; nenhum teste completo foi repetido.

## Conclusão

**Risco alto e confirmado de integridade/escopo para reservas administrativas sem `stay_id`.** O token identifica uma linha em `active_stays`, mas operações de hóspede também tratam como própria qualquer reserva sem `stay_id` do mesmo apartamento. Portanto, um link válido de outra estadia no mesmo apartamento pode visualizar a hora/ID próprio atribuído pelo resumo e alterar uma reserva de balcão sem vínculo, se o dia também passar as validações temporais atuais. A regra de associação por apartamento não identifica o hóspede correto.

**Não foi encontrada exposição de nome, WhatsApp ou observações por essas rotas de hóspede.** O resultado confirmado é exposição limitada de horário/referência e possibilidade de alterar a linha. Não houve acesso a banco real, então a ocorrência em dados hospedados não foi verificada.

## Comportamento verificado no código

1. **Reserva administrativa:** `createReceptionReservation` grava `guest_checkout_date: null` e não envia `stay_id`; `reservations-stay.test.ts` confirma que `stay_id` fica ausente. A recepção mantém o controle administrativo autenticado.
2. **Reserva vinculada:** `createGuestReservation` deriva e grava o `stay.id`. Quando outro link tem um `stay.id` diferente, o resumo e a lista filtram esse registro e a troca o recusa.
3. **Duas estadias consecutivas no mesmo apartamento:** reservas com vínculo explícito à estadia anterior são recusadas como próprias pelo token novo. Porém, uma reserva administrativa sem vínculo não contém informação que permita atribuí-la a uma das estadias. O resumo a considera própria pelo apartamento; a troca admite `stay_id === null`. Datas passadas podem restringir o uso pela UI/listagem, mas não substituem titularidade, e não existe `check_in_date` no contrato `active_stays` examinado.
4. **Dois tokens vigentes:** a emissão insere uma nova linha/token em `active_stays`; não revoga nem substitui o anterior. `getValidatedGuestStay` resolve cada token individualmente e o conserva enquanto o respectivo checkout ainda é válido. Assim, tokens de estadias diferentes podem coexistir como válidos durante sua janela. Eles ficam isolados para reservas com `stay_id` distinto, mas ambos podem tratar uma linha administrativa sem vínculo do apartamento como própria.
5. **Consulta de outra estadia:** `getReservationDaySummary` agrega horários ocupados globalmente para disponibilidade (sem devolver apartamentos ao hóspede). Para uma linha com `stay_id` de outra estadia, não devolve ID ou hora como `ownSlot`; a hora continua presente no agregado de disponibilidade, como ocorre com as demais reservas. Para uma linha administrativa nula, pode devolver hora e ID como se fossem próprios pelo apartamento. `listMyReservations` também aceita `stay_id` nulo, limitado a hoje até checkout, e devolve apenas ID, instalação, data e hora. Linhas explicitamente ligadas a outra estadia não aparecem como próprias.
6. **Alteração de outra estadia:** `changeGuestReservation` busca por apartamento, instalação, data e status ativo. Rejeita `stay_id` divergente, mas aceita nulo. Logo, a reserva de balcão sem vínculo pode ser alterada por um token do mesmo apartamento, sem reenvio do formulário administrativo, se a data/horário passar as validações e a consulta identificar uma única linha.
7. **Dados pessoais:** resumo seleciona ID, hora, apartamento e `stay_id`; listagem do hóspede seleciona ID, instalação, data, hora e `stay_id`; a leitura de reconciliação H3.1 seleciona hora e campos de associação e retorna só `slotStart`; a alteração retorna só o ID. Essas rotas não selecionam/devolvem `guest_name`, `guest_whatsapp` ou `notes`. A consulta de contato da estadia é pelo token resolvido e seu `active_stays.id`.

## Evidências e limites

- `src/app/actions/reservations-stay.test.ts`: mock confirma criação de reserva guest com `stay_id` e reserva administrativa sem vínculo.
- `src/app/actions/reservations-summary.test.ts`: mock confirma que `stay_id` de outra estadia não vira `ownSlot`; não cobre a seleção de reserva administrativa nula de outro hóspede/estadia.
- `src/app/actions/reservations-change.test.ts`: mock confirma rejeição de `stay_id` divergente e, explicitamente, aceita reserva da recepção com `stay_id: null`. Esse teste registra o comportamento, não prova isolamento cross-stay.
- `src/app/actions/reservations-reconcile.test.ts`: mocks confirmam que a leitura de reconciliação H3.1 exige `stay_id` igual, ou, para legado sem vínculo, `guest_checkout_date` igual; também verifica que não retorna contato/observações. Isso cobre somente a action de reconciliação, não o resumo/listagem/troca normais.
- `src/app/actions/stays-contact.test.ts` cobre contato isolado por registro de estadia em mocks. `src/lib/my-reservations.test.ts` testa ordenação/rotulagem pura, não a consulta real ou autorização entre tokens.
- Os 291 testes locais previamente executados incluem esses testes mockados. Não foi iniciado PostgreSQL nesta investigação; não há teste de integração com duas linhas reais de `active_stays`, dois cookies/tokens simultâneos, API/PostgREST, UI com dados de dois hóspedes, nem prova de corrida. As 10 integrações da H1 são evidência histórica e não foram repetidas nem representam H3.1D.
- A busca nos specs encontrou os 291 testes unitários sob `src` sem marcadores `.skip`, `.todo`, `.only`, `.fails` ou variantes focadas. Os sete testes originais da recepção foram preservados.
- Há um `test.skip` intencional em `tests/e2e/reception-experiences.spec.ts`: bloqueia o cenário em cada um dos dois viewports quando `EXPERIENCE_E2E_PASSWORD` não está definido ou `PLAYWRIGHT_BASE_URL` não aponta para localhost/127.0.0.1. E2E não foi iniciado nesta etapa; portanto, esses dois casos continuam não executados, e seriam pulados sem os pré-requisitos descartáveis. Não classifico isso como teste inadvertidamente ignorado, mas não afirmo cobertura E2E.

## Risco e proposta sem implementação

Classificação: **alto — autorização/escopo de escrita entre estadias e integridade operacional; confidencialidade de PII não demonstrada como afetada.** Até uma decisão do hotel, a regra de segurança recomendada é que ações de hóspede só consultem/alterem linhas com `stay_id` exatamente igual ao token atual. Linhas legadas/administrativas nulas permaneceriam administráveis pela recepção e poderiam seguir contando como ocupadas na disponibilidade, mas não seriam atribuídas a hóspedes por apartamento.

Se o hotel quiser permitir que um hóspede veja ou altere uma reserva lançada pela recepção, a reserva precisa de associação inequívoca à estadia (por exemplo, recepção selecionar a estadia ativa ao registrar). Não usar somente apartamento ou checkout como substituto de `stay_id`; ambos podem ser compartilhados/repetidos. Não fazer backfill automático de linhas antigas ambíguas.

## Decisões necessárias do hotel

1. Reservas lançadas pela recepção pertencem a uma estadia específica, à unidade durante uma janela, ou são sempre exclusivas da recepção?
2. A recepção deve associar a reserva a um hóspede/estadia ao criá-la? Como proceder quando houver dois links ou estadias válidas para o mesmo apartamento?
3. Um hóspede pode alterar uma reserva lançada pela recepção? Se sim, quais estados de associação e janela de datas permitem isso?
4. Ao reemitir o link, o link anterior deve ser revogado imediatamente, continuar válido até checkout, ou coexistir em uma janela definida? Como lidar com estadias sobrepostas/alteradas?
5. Qual é a janela de acesso da estadia, dado que o modelo atual guarda checkout e token, mas não check-in?
6. Para linhas administrativas históricas sem vínculo, a recepção deve mantê-las sob controle exclusivo ou associá-las manualmente quando houver evidência confiável?

## Próxima validação autorizável

Após decisões, preparar instância e fixtures descartáveis com duas estadias do mesmo apartamento, tokens separados e linhas vinculadas a cada estadia mais uma linha administrativa nula. Cobrir resumo, `listMyReservations`, troca, reconciliação, renovação/revogação, duas sessões simultâneas e ausência de PII; verificar estado persistido e garantir limpeza. E2E deve testar a jornada pela UI com cookies distintos. Nenhum desses testes foi iniciado nesta etapa.
