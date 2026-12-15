# Matriz de regressões

Cobertos no PostgreSQL sintético: pax e limite, desconhecido legado, ciclos de reabertura, pizza sem sessão, transferência sucessiva, horário, rollback e permissões selecionadas. Testes de action cobrem quantidade inválida e reabertura autenticada com mock. As suítes H5.B anteriores foram preservadas; h5b-history.sql original tornou-se incompatível com D09 por não informar pax e sua cópia h5b1-history.sql mantém o cenário atualizado. Ver H5B1_RELATORIO_FINAL.md para gates e pendências.

Retomada: testes de cutover e corridas adicionais em tests/auditoria/h5b1-cutover-*.py, h5b1-snapshot-30.py e h5b1-wine-pizza-races.py; requerem containers/bancos descartáveis preparados e datas livres. A corrida de vinho reproduziu e confirmou correção de inscrição após transferência. Os scripts não executam Supabase completo.
