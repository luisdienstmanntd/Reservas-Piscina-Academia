# H3 — Academia

Candidato `76de4978717edb6bd083a0b4f0b353c2f825afdf`. [Matriz H3](H3_MATRIZ_TESTES.md)

- 24 horários exclusivos de uma hora. A grade admite 00h e 23h e a planilha pode exibir 00h por último; o cálculo usa a data civil do slot. À meia-noite de São Paulo começa o novo dia; às 01h encerra o slot das 00h. 09h da academia segue exclusiva e selecionável pelo hóspede. [Grade](../../src/lib/reservations.ts) · [Validação](../../src/lib/reservation-slot-validation.ts)
- Reserva ativa por horário e reserva diária por apartamento têm a instalação nas chaves. Criação e troca consultam a instalação solicitada; bloqueio e desbloqueio só afetam sua chave. Cancelar mantém os dados da linha e libera a ocupação ativa. A garantia concorrente do candidato e a separação das instalações têm evidência anterior em PostgreSQL; a H3 usou essa referência. [Evidência anterior](H2_1V1_CORRECAO_CUTOVER.md)
- A aplicação reaproveita a jornada de piscina para cadastro, troca, bloqueio, histórico e avisos. As regressões H3-D01, H3-D02 e H3-D03 afetam o código compartilhado. H3-D03 envolve a passagem da piscina para a academia com as consultas respondendo fora de ordem.
- O aceite operacional requer criar e trocar na academia em paralelo a uma reserva de piscina do mesmo apartamento, confirmar ocupação independente, cancelar no balcão e reservar o slot liberado com outra sessão. Conferir 23h, 00h e a mudança de dia com relógios distintos, reload e celular. O fluxo completo em navegador fica pendente. [Matriz H3](H3_MATRIZ_TESTES.md)
