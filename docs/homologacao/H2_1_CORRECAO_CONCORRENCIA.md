# H2.1A — Correção de concorrência entre bloqueios e reservas

Base auditada antes das mudanças: `600659358b5e0ee7de208ffdaa651fe95dbf4e95`. Alterações locais no checkout isolado. As 30 migrations originais e os relatórios H2 foram preservados.

## Causa e caminhos de escrita

As Server Actions consultavam disponibilidade antes de criar reserva ou trocar o horário. A recepção consultava reservas ativas antes de criar um bloqueio. Depois dessas leituras, as escritas iam para tabelas diferentes. O trigger antigo de reservas em `20261112022527_slot_blocks.sql` lia apenas bloqueios já visíveis à transação. Não havia um recurso comum que obrigasse uma escrita a aguardar a outra. Em C04/C05 ambos os comandos confirmaram e a junção por instalação/data/slot encontrou uma reserva ativa e um bloqueio vigente.

- Criação por hóspede ou recepção: `createGuestReservation`, `createReceptionReservation`. Troca: `changeGuestReservation`, compara status e slot anterior antes de atualizar. A recepção não oferece alteração independente de horário no código auditado; a eventual alteração SQL do slot entra no mesmo trigger. As edições administrativas de nome, observações, WhatsApp e flags não tocam a chave.
- Bloqueio/liberação: `setSlotBlocked` insere em `slot_blocks` ou preenche `released_at`. O novo trigger também cobre edição de chave e reativação por SQL. O cancelamento lógico muda `status` e participa da coordenação de saída. DELETE direto, quando permitido ao papel, também coordena a saída. TRUNCATE privilegiado utiliza os locks de tabela do PostgreSQL e só remove dados; a estrutura auxiliar não guarda ocupação.
- Sem RPC adicional. Policies, autorização de hóspede/recepção, índices parciais de reserva e bloqueio, limite por apartamento, vínculo de estadia, auditoria, histórico e peculiaridade das 09h da piscina permanecem aplicáveis.

## Implementação

A migration `20261213223639_reservation_slot_interlock.sql` instala triggers em ambas as tabelas. Eles escrevem em uma tabela de coordenação privada cuja chave é exatamente `(facility, day, slot_start)`. A chave antiga e a nova, quando ocupadas, são visitadas na mesma ordem. O UPSERT adquire um lock transacional e gera uma nova versão de linha mesmo quando a chave já existe. A verificação da tabela oposta, no mesmo trigger, só ocorre depois da escrita de coordenação. Em Read Committed, a checagem vê o vencedor que já confirmou. Um snapshot de Repeatable Read ou Serializable que perdeu a disputa pode ser abortado pelo PostgreSQL com `40001`. O lock termina em commit ou rollback, independente de afinidade de sessão no pool. [Isolamento no PostgreSQL 17](https://www.postgresql.org/docs/17/transaction-iso.html)

O trigger retorna `P0001` com detalhes estáveis e as actions mapeiam esses dois detalhes para as mensagens de conflito que já utilizavam. A tabela privada contém só chaves de calendário, tem RLS e privilégios revogados para os papéis da API. A função trigger usa `SECURITY DEFINER` para mediar exclusivamente a escrita interna, `search_path` vazio e nenhum EXECUTE direto para esses papéis. O procedimento antigo de bloqueio fica no schema público para reversão; o trigger novo assume a verificação.

Foram consideradas três opções. Advisory locks economizariam linhas persistentes, mas sozinhos não atualizariam o snapshot antigo de Repeatable Read. Uma RPC transacional seria útil para uma API futura, mas não cobriria todos os caminhos SQL enquanto coexistissem escrita direta e clientes antigos. Uma tabela que materializasse ocupação também permitiria unicidade, mas teria que manter estado duplicado em todas as transições e operações de manutenção. A solução adotada guarda apenas as chaves necessárias para coordenação, sem hash e sem colisões de recursos.

## Legado e reversão

Durante a instalação, a migration bloqueia escritas nas duas tabelas até a conclusão da checagem e da troca de triggers. Se encontrar conflito, aborta com `23514` e informa sua quantidade. As linhas são preservadas. Para um rollout futuro, rodar uma checagem somente leitura autorizada, analisar cada chave com a operação e obter decisão por registro. A resolução proposta é cancelar logicamente a reserva ou liberar o bloqueio escolhido pelo responsável, preservando auditoria. Não estabelecer prioridade automática.

O script local `work/h21-tools/rollback.sql` restaura o trigger antigo e remove o schema de coordenação dentro de uma transação. Ele não mexe nos registros-fonte. Reverter retiraria a garantia de consistência entre as tabelas; numa implantação futura, suspender as mutações de reserva e bloqueio antes de considerar essa reversão. O rollback de código remove somente o mapeamento de conflitos. Preservar a migration aplicada no histórico e usar migration compensatória se algum dia for publicada. Validação prévia em base descartável obrigatória.

A ordenação é por mutação de linha. Transações administrativas que alterem diversas chaves em ordens arbitrárias ainda podem encontrar deadlock; o PostgreSQL aborta uma transação. A tabela auxiliar cresce por chave tocada e o UPSERT gera versões sujeitas a vacuum. Monitorar tamanho, contenção e lock timeout em homologação, sobretudo nos horários disputados. Não limpar a tabela de coordenação enquanto houver operações concorrentes.
