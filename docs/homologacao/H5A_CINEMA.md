# H5.A — Cine in Toscana

Base `600659358b5e0ee7de208ffdaa651fe95dbf4e95`; análise estática, mocks e PostgreSQL descartável, sem afirmar estado hospedado. Cenários e status: `H5A_MATRIZ_TESTES.md`.

- A sessão é identificada por experiência e dia; recebe título não vazio até 200 e hora HH:MM. `setupExperience` usa upsert sem sobrescrever duplicata. Há cinco linhas, que representam inscrições, não necessariamente pessoas; cinema aceita somente hóspedes e exige apartamento em lista válida e nome. O esquema não registra quantidade de pessoas nem unicidade por hóspede/apartamento: não concluir que 5 linhas sejam 5 lugares físicos nem que inscrição duplicada por pessoa seja impedida.
- Edição de título/hora compara os valores anteriores: atualização obsoleta é recusada se os valores mudarem; teste existente com mock. Isso não equivale a versão monotônica (ABA não avaliado). Mudança de data usa RPC com bloqueio das tabelas e rejeita destino ocupado; concorrência real da mudança não foi ensaiada. Sem FK direta entre sessão e inscrição; gatilho verifica sessão na inserção/mudança de dia, não valida integridade em todo caminho privilegiado.
- Exclusão de inscrição é DELETE físico condicionado à revisão; exclusão de sessão pela RPC apaga fisicamente inscrições. `H5A-H01` demonstrou em PostgreSQL descartável com dados sintéticos. Não há status separado de cancelamento ou trilha própria das experiências no esquema inspecionado. Operações sobre sessão realizada não distinguem passado de futuro; não foi investigado banco hospedado.
- Testes de componentes com mocks cobrem criação, alteração visual e confirmação de exclusão; testes reais de navegador/API, expiração e integração com ambiente Supabase não foram feitos. Dados e efeitos reais não inferidos.

Fontes: `src/app/actions/experiences.ts`, `src/app/recepcao/experience-sheet.tsx`, migrations `20261115121857`, `20261115131550`, `20261116124012`, `20261116211936` e `20261116221809`.
