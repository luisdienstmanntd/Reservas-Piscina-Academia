# H3.1 — Correções funcionais locais

Atualizado em 13/12/2026. Esta nota complementa a auditoria H3; consulte [productlog.md](../../productlog.md) para o histórico e [H3_MATRIZ_TESTES.md](H3_MATRIZ_TESTES.md) para os limites da evidência anterior.

## Escopo e estado

Autorização H3.1: corrigir apenas D01, D02 e D03 e reforçar os testes das experiências Piscina e Academia. Alterações locais não commitadas na branch `homologacao/h21-reservation-interlock`; HEAD permanece `76de4978717edb6bd083a0b4f0b353c2f825afdf`. A migration candidata e os 30 arquivos originais não foram modificados. Nenhum acesso a serviço hospedado, deployment ou teste com dados reais.

## Correções

- **D01 — entrada de horário:** `isValidSlotStartInput` valida tipo, formato e faixas de hora/minuto/segundo antes de normalizar. Os schemas Zod da reserva de hóspede e recepção e a validação de bloqueio da recepção usam a mesma fronteira; `validateStayAndSlot` também rejeita segmentos excedentes. Formatos válidos sem segundos e horas com um dígito continuam aceitos.
- **D02 — resposta perdida na troca:** o cliente guarda o ID da reserva que o próprio resumo já identificou e, após exceção de transporte, consulta uma action mínima. O servidor revalida a estadia vigente, ID, instalação, data, apartamento, estado ativo e vínculo (ou checkout igual para registros legados sem `stay_id`), retornando somente a hora. Se a nova hora for confirmada, conclui o fluxo sem reenviar a troca; se a consulta continuar antiga ou não puder confirmar, informa estado incerto e orienta conferir “Suas reservas”. A mensagem não declara que nada foi alterado.
- **D03 — grade fora de ordem:** cada carga recebe geração; somente a resposta da geração atual e da combinação ainda selecionada de instalação/data pode atualizar linhas, erros ou indicador de carga. Cleanup invalida cargas antigas; setup restaura o estado montado para compatibilidade com React Strict Mode.

## Evidência

- RED antes da correção foi observado no espelho de testes isolado e sanitizado: D01 aceitou `13:00:00:` e `09:00:00:`; D02 mostrava que nada havia sido alterado após resposta perdida; D03 permitia que respostas atrasadas substituíssem a grade atual. Os casos D03 iniciais com fixtures de polling foram revisados: fixtures inconsistentes foram descartadas e o teste final de polling usa respostas controladas.
- GREEN: TypeScript `tsc --noEmit` passou; ESLint passou sem erros nem avisos; Vitest completo passou com **41 arquivos / 291 testes**, incluindo os sete testes originais da recepção preservados. Os 40 testes focados em fronteiras, resumo, reconciliação, D02 e D03 e os testes preexistentes focados também passaram.
- Execução no espelho `work/h3-run`, Node 22 e Vitest 3.2.7. Ambiente limpou variáveis Supabase/Vercel/DB e ativou preload que bloqueia rede. Isso sustenta a contenção dos testes de Node/Vitest, não da aplicação Next em navegador.
- Testes de integração com PostgreSQL/PostgREST, E2E, build, CI remota e comportamento de eventual consistência em serviço real não foram executados nesta etapa. Nenhuma evidência histórica de banco foi repetida.

## Delta da suíte e arquivos H3.1

Baseline H1: 264 testes. Resultado após H3/H3.1: 291 testes, **27 líquidos adicionados**:

- `src/h3-middleware.test.ts`: 5 testes de contrato do link;
- `src/lib/h3-reservation-boundaries.test.ts`: 5 testes de fronteiras/D01;
- `src/components/h3-guest-booking.test.tsx`: 7 testes D02;
- `src/app/actions/reservations-reconcile.test.ts`: 5 testes da leitura/reconciliação;
- `src/app/recepcao/reception-dashboard.test.tsx`: 5 testes D03 adicionados aos 7 testes preexistentes, todos preservados.

As quatro falhas RED originais do registro `work/h3-evidencias/red.log` (D01 piscina, D01 academia, D02 e D03) agora são asserções normais: não usam `it.fails`. Busca nos specs sob `src` não encontrou marcadores `skip`, `todo`, `only` ou `fails`, nem variantes focadas. Nenhum teste existente foi removido.

Arquivos de código/teste e continuidade tocados especificamente no escopo H3.1:

- `src/app/actions/reservations-summary.test.ts`
- `src/app/actions/reservations.ts`
- `src/app/actions/reservations-reconcile.test.ts` (novo)
- `src/app/recepcao/reception-dashboard.test.tsx`
- `src/app/recepcao/reception-dashboard.tsx`
- `src/components/guest-booking.tsx`
- `src/components/h3-guest-booking.test.tsx` (novo)
- `src/lib/booking-zod.ts`
- `src/lib/reservation-slot-validation.ts`
- `src/lib/reservations.ts`
- `productlog.md`
- `IA_ESTADO.md`
- `docs/homologacao/ROADMAP.md`
- `docs/homologacao/REGISTRO_RISCOS.md`
- `docs/homologacao/H3_1_CORRECOES.md`

Os specs `src/h3-middleware.test.ts` e `src/lib/h3-reservation-boundaries.test.ts` também compõem o delta de 27 em relação à baseline, mas foram criados na auditoria H3; os dois novos specs acima e as cinco regressões do dashboard pertencem à H3.1.

## Limites e pendências

- O ID de reserva é dado opaco de referência do próprio resumo; a action de reconciliação reautoriza o escopo no servidor e não devolve contato nem observações. A regra atual de titularidade/associação de reservas sem vínculo na troca original não foi alterada. Links simultâneos e revogação permanecem pendentes em H3.
- A consulta de reconciliação pode não observar imediatamente uma gravação; após uma leitura inicial ainda antiga, há uma segunda leitura breve. Se não houver confirmação, a interface mantém o resultado como incerto e não repete a mutação.
- A evidência local não homologa operações concorrentes contra PostgreSQL, isolamento real entre estadias, janela de 09h da piscina, nem corte de calendário em aba longa. Esses itens continuam no roadmap e registro de riscos.
- Nenhum commit, push, PR, merge, deploy, migration, chamada a Supabase hospedado ou etapa H4. A próxima decisão é revisão do diff e autorização separada para qualquer publicação.
