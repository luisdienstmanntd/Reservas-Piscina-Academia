# Pizza sem sessão — estado parcial

Dia com inscrições e sem sessão usa marcador próprio e cancelamento lógico sem criar sessão fictícia. Teste sintético cobriu ausência de registros, múltiplas inscrições, repetição e rollback. Um erro adicional foi reproduzido: transferência de dia anteriormente transferido retornava false após mudar a data; validação foi antecipada e h5b-move-rollback.sql passou. Não se concluiu a matriz integral de dez casos. Reabertura após cancelamento depende de decisão explícita; o candidato a bloqueia provisoriamente, portanto o comportamento não está homologado.
