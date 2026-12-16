# Registro de riscos de homologação

Base analisada em H0/H1: `600659358b5e0ee7de208ffdaa651fe95dbf4e95`. Mantenha os identificadores em revisões futuras. Evidências: [H0](H0_DIAGNOSTICO.md), [H1 isolamento](H1_ISOLAMENTO.md) e [H1 baseline](H1_BASELINE.md).

- **R-001 · Bloqueador · Ambiente de testes.** E2E legado cria estadia/reserva, segue link absoluto, depende do ambiente e não limpa. Playwright pode usar servidor reutilizado e backend externo. A contenção comprovada vale para a execução H1. **Aceite futuro:** runner com identidade de servidor e banco descartáveis, preflight obrigatório, bloqueio de origem e redirects e fixtures determinísticas com limpeza.
- **R-002 · Alto · Credencial literal histórica.** Possível senha de recepção pública no histórico. Origem e resultado estático no relatório H1. **Aceite futuro:** proprietário classifica exposição, define rotação se pertinente e autoriza substituir por credencial exclusivamente de teste.
- **R-003 · Alto · Bloqueio × reserva.** Garantia de exclusão entre tabelas depende de interleaving concorrente ainda não testado. **Aceite H2:** corrida determinística e repetível, com invariantes verificados incluindo troca e desbloqueio.
- **R-004 · Alto · Lotação de vinho/pizza.** Excesso visualmente confirmável e sem invariante transacional na action. **Aceite H4:** regra do hotel para excesso e edição, cobertura de simultaneidade e trilha quando aplicável.
- **R-005 · Alto · Exclusão e privacidade.** Remoção física das experiências, exclusão de sessão sem revisão e retenção de contato externo sem política comprovada. Fallback de capacidade de vinho pode encobrir erro de leitura. **Aceite H4:** regra aprovada e teste de concorrência, falha e restauração.
- **R-006 · Alto · Cobertura operacional.** CI do SHA cobre tsc, lint e suíte padrão. RLS/grants completos, integração do schema, fluxos em navegador e regressões de operação ainda dependem das etapas H2–H5.
- **R-007 · Médio · Continuidade Git.** Checkouts divergentes, deltas locais, branches residuais e PR #2 fechado sem merge. **Aceite:** partir do SHA confirmado e recuperar somente deltas com intenção comprovada. Preservar staging e worktrees.
- **R-008 · Alto · Produção e histórico.** Dois contextos Vercel, alias oficial e paridade de migrations ainda não associados por evidência de release. Productlog traz relato histórico de rotação de chave e dados de teste. **Aceite H5/H6:** responsável confirma ambiente, dados, SHA e procedimento de reversão mediante autorização.
- **R-009 · Alto · Guarda de integração permissiva.** Integração verifica host/porta por substring. Há DELETE de fixtures e uma rotina de retenção com escopo global. **Aceite H2:** validar origem exata e identidade de instância, manter ausência de rota externa, limitar o banco à fixture descartável.
- **R-010 · Médio · Build depende de Google Fonts.** Compilação importa Inter e Playfair Display de origem externa. **Aceite:** build reproduzível em rede contida com ativos/cache auditados, ou proposta de empacotamento local aprovada. Não usar acesso a produção para resolver.
- **R-011 · Médio · Documentação divergente.** Inventário de migrations, Node mínimo, status de fases e retenção no README não refletem integralmente a árvore atual. **Aceite:** reconciliar por referências cruzadas após verificar comportamentos e autorizações.
- **R-012 · Médio · Teste vazio e E2E frágil.** Vitest permite seleção vazia. O E2E legado fixa data no ano corrente e depende de interface que mudou. **Aceite:** conferir totais reais de CI e tornar o fluxo independente da data corrente.


- **R-013 · Médio · Reprodutibilidade offline do lockfile.** Há 341 entradas sem URL/integridade no lock. A H1 preencheu o cache com a versão fixada e integridade do registro, preservando o lockfile. **Aceite futuro:** manter cache verificável ou autorizar normalização do lockfile em mudança independente, sem troca de versões.

- **R-014 · Médio · Lacuna no teste de vínculo da estadia.** O Vitest mostrou TypeError em stderr porque o mock do teste de stay_id não implementa update para a gravação de contato. O teste passou pela asserção principal. **Aceite H2/H3:** verificar o vínculo e a persistência de contato em cenários separados e testar o fallback de erro com mock explícito.

## Evidência acrescentada na H2

- **R-003 confirmado.** C04 e C05 terminaram com bloqueio e reserva ativa 30/30 em cada caso. Regressão permanece vermelha. Prioridade bloqueadora.
- **R-004 confirmado como comportamento, decisão em aberto.** Vinho e pizza permitem total acima da capacidade, inclusive com alteração e concorrência. Definir se excedente exige consentimento, papel ou trilha.
- **R-005 agravado.** Exclusão física confirmada. Pizza sem sessão aceita inscrição mas não é excluída pela RPC e, depois de excluir uma sessão existente, o banco pode aceitar nova inscrição sem sessão. Regra de histórico e encerramento fica pendente.
- **R-015 · Alto · Fixture de retenção da integração.** As sete execuções falharam no INSERT em lote por status ausente em algumas linhas. Complementares SQL aprovados; reexecutar suíte original após correção de fixture autorizada. Evidência `integration.log`.
- **R-016 · Alto · Bootstrap de pg_cron.** A migration 7 falha no PostgreSQL 17/PGDG sem extensão previamente criada. Registrar o pré-requisito e acrescentar validação de setup no ambiente de homologação. Não editar a migration histórica.
- **R-017 · Alto · Exclusão de pizza sem sessão.** Regressão separada falhou: RPC retorna falso e resta uma inscrição. Definir atomicidade, histórico e reabertura permitida, depois corrigir com teste. Evidência `pizza-regression.jsonl`.
- **R-018 · Médio · Limite da validação de estadia.** SQL aceita escrita com FK após expiração lógica. Jornada da aplicação e política temporal durante a requisição ainda não comprovadas (C16); verificar no fluxo autorizado.
- **R-019 · Médio · Privilégios amplos e paridade.** `service_role` tem DELETE/TRUNCATE em tabelas centrais no laboratório. O perfil mostrou negativas corretas para os papéis públicos, mas gateway/grants padrão do stack Supabase completo precisam de validação. Power BI tem metadados potencialmente reidentificáveis.
- **R-020 · Médio · Proteção de main.** A autorização menciona leitura independente anterior com `protected=false`. Revalidar status e regras vigentes em etapa autorizada; nenhuma configuração foi alterada.


## Revalidação H2.1

- **R-003 · Mitigado no candidato local.** As 400 disputas, 100 por direção em cada cenário, terminaram sem estado incompatível. Produção e stack Supabase completo continuam por validar. Risco residual de deadlock em transações multirrecursos fora da ordenação e contenção em slots quentes. Monitorar retries e timeouts; não limpar chaves de coordenação durante atividade.
- **R-015 · Fixture corrigida localmente.** Status e anonimização explícitos no payload. Integração 10/10, retenção 7/7 e 10 verificações SQL complementares aprovadas.
- **R-021 · Pré-condição de rollout.** A migration aborta se encontrar reserva ativa e bloqueio vigente para a mesma chave. Validar em modo leitura com autorização, reportar a contagem e revisar os casos com a recepção antes de decidir por cancelamento ou desbloqueio auditado. A reversão restaura a exposição a R-003 e requer pausa de escritas se for usada após publicação.
- **R-022 · Timeout intermitente na suíte unitária.** A primeira execução concorrente excedeu 5 s em um teste de interface da recepção; repetição integral com dois workers passou no timeout original. Preservar ambos os logs e observar a recorrência na CI.
- **Demais riscos H0/H1/H2 permanecem abertos**, em especial R-002 (credencial), R-004/R-005/R-017 (experiências), R-008 (paridade), R-010 (build), R-013 (offline), R-014 (mock), R-016/R-019 (Supabase e permissões), R-018 (expiração) e R-020 (main).


## Revisão H2.1R

- **R-023 · Alto · Snapshot no cutover.** A tabela auxiliar nasce vazia. A prova H2.1 de snapshots fortes cobre disputas pós-migration. Uma transação com snapshot anterior ao mecanismo é risco de recorte de instalação, ainda sem reprodução. Gate futuro: drenar transações antigas, testar o corte e avaliar preseed das chaves ativas se não houver garantia operacional.
- **R-024 · Alto · DDL pode bloquear leituras.** DROP TRIGGER pede AccessExclusiveLock no PostgreSQL 17. Definir janela, limites de lock/statement, medição com volume sintético e critérios de abortar antes da publicação. A reversão também pede locks e restaura R-003.
- **R-025 · Médio · Regressão versionável pendente de execução positiva.** Teste C04/C05 preparado com socket, identidade e barreira de rede. Sintaxe e guarda de ambiente conferidas. Docker indisponível impede o gate da API local e o ensaio do novo runner nesta etapa.
- **R-022 · Em monitoramento.** O timeout de calendário da H2.1 não reapareceu em 20 execuções focadas. Manter logs, limite de 5 s e configuração de workers explícita. Nenhuma asserção foi alterada.

Os demais estados de risco da H2.1 permanecem vigentes. Consulte [H2.1R](H2_1R_REVISAO_TECNICA.md).


## Evidência H2.1V

- **R-023 · Confirmado, bloqueador.** Seis operações com snapshot preexistente confirmaram reserva ativa com bloqueio vigente em RR/Serializable. Três READ COMMITTED recusaram a mutação incompatível. A H2.1V preservou a migration candidata. Aceite futuro: pré-carregar chaves ativas na coordenação, repetir matriz nos níveis ensaiados, e comprovar pausa/drenagem antes de qualquer cutover.
- **R-024 · Confirmado operacionalmente.** A elevação para AccessExclusiveLock bloqueou novo leitor e escritor. Timeouts de 950 ms nos locks inicial e exclusivo causaram rollback completo. Estimar com volume local, limitar a espera e drenar leitores/transações em janela autorizada. A reversão SQL restaura o defeito original.
- **R-025 · Runner SQL verificado; API continua bloqueada.** Runner permanente original saiu 1 em quatro violações; candidato saiu 0 nas quatro ordens. Três configurações indevidas rejeitadas antes de psql, cleanup por fixture validado. Falta gate no Supabase completo; CI descartável apenas proposta.
- **R-026 · Infraestrutura local bloqueada.** Docker Desktop registrado sem executáveis esperados e sem endpoint do engine. WSL2 executável e CLI Supabase 3.6.0 presente. Reparação ou provisão alternativa exige autorização; não alterar Windows/WSL por conta própria.

Permanecem as pendências H0–H2.1R sem reclassificação automática.


## Revalidação H2.1V.1

- **R-023 · Corrigido na candidata no PostgreSQL ensaiado.** A pré-carga fez as 180 tentativas com snapshots anteriores abortarem com `40001`. Sem incompatibilidade. Drenagem de transações antigas continua obrigatória no rollout; stack Supabase completo permanece aberto.
- **R-024 · Mantido.** Contenção de DDL e da fase de pré-carga foi observada. Timeout e falha tardia reverteram totalmente. Medir volume/tempo e controlar janela; rollback não permite retomar escritas sob proteção anterior.
- **R-027 · Custo da pré-carga e crescimento.** O backfill lê o conjunto ocupado e gera tuplas/índice/WAL. No laboratório, 24.820 chaves consumiram cerca de 2,01 MiB. Em etapa autorizada, estimar volume sem expor dados, verificar lock/statement limits e monitorar tabela e autovacuum; manter o bloqueio operacional se a janela estourar.
- R-026 e demais pendências do Supabase, produção e outras experiências continuam vigentes. [Relatório H2.1V.1](H2_1V1_CORRECAO_CUTOVER.md)


## Reavaliação H3.1

- **R-028 · Correção local implementada e coberta.** Respostas da grade antiga são invalidadas por geração e seleção atual; Vitest cobre piscina/academia, troca rápida de data e polling atrasado. Homologação em navegador continua pendente.
- **R-029 · Correção local implementada e coberta.** A resposta perdida inicia consulta mínima da própria reserva, não reenvia a troca e declara incerteza até confirmação. Leitura antiga ainda é possível; a interface orienta conferência manual.
- **R-030 · Correção local implementada e coberta.** Validação estrutural e de limites precede normalização para hóspede/recepção/bloqueio.
- **R-031 · Alto · Confirmado (H3.1D).** Reserva administrativa sem `stay_id` e `guest_checkout_date` é considerada própria pelo número do apartamento no resumo/lista e aceita pela action de troca. Dois tokens/estadias da mesma unidade podem consultar a hora/referência e um deles pode alterar a linha sem vínculo. Não foi encontrada exposição de nome, WhatsApp ou observações nessas rotas. Evidência mockada/estática; ocorrência em banco real não verificada. Correção depende de decisão sobre associação de reserva de balcão.
- **R-032 permanece aberto**, assim como R-001, R-006 e R-008. Testes locais não comprovam banco, browser, rede da aplicação, integração, publicação ou operação real.

## H3.1D — evidência e contenção proposta

- Código do token isola linhas cujo `stay_id` está preenchido e é diferente; emissão de link insere novo token sem revogar o anterior. Linhas administrativas não vinculadas ficam ambíguas e podem ser usadas por qualquer link atual do mesmo apartamento. O teste existente de troca aceita explicitamente `stay_id: null`, enquanto o teste de outra estadia rejeita apenas um ID divergente.
- **Proposta, não implementada:** reservar ações de hóspede a `stay_id` igual ao token. Não atribuir linhas nulas apenas pelo apartamento ou checkout. Se o hotel quiser acesso do hóspede a reservas lançadas pela recepção, exigir associação explícita e definir o comportamento com múltiplos tokens. Manter linhas antigas ambíguas sob gestão da recepção até decisão e eventual associação manual validada.
- Decisões sobre propriedade das reservas de balcão, reemissão/revogação e janela do link (o modelo não tem check-in) são do hotel. Ver [relatório H3.1D](H3_1D_ISOLAMENTO.md); após decisões, autorizar testes descartáveis de duas estadias, dois tokens, lista, resumo, alteração e UI.


## Evidência da H3

- **R-028 · Alto · Estado de grade fora de ordem, comprovado (H3-D03).** Uma resposta da piscina sobrescreveu os bloqueios exibidos na academia. A grade usa as linhas retornadas para ações administrativas. Aceite: resposta da seleção anterior não altera a grade atual nem torna seus controles acionáveis; testar troca de data, instalação, polling e recarga.
- **R-029 · Médio · Resultado de troca indeterminado, comprovado (H3-D02).** A perda da resposta gera mensagem de nenhuma alteração. Aceite: estado incerto explícito e reconciliação antes de orientar reenvio.
- **R-030 · Médio · Normalização permissiva, comprovada (H3-D01).** A validação aceita segmento extra no formato do horário de ambas as instalações. Aceite: validar o valor inteiro antes de normalizar, com compatibilidade de formatos legítimos.
- **R-031 · Alto · Titularidade de balcão e sobreposição de links.** A leitura/troca de reserva sem vínculo usa apartamento; emitir novo link não invalida o antigo automaticamente. Aceite: regra formal e teste de duas estadias; comprovar isolamento inequívoco se exigido pelo hotel.
- **R-032 · Médio · Datas e horário civil.** Janela da linha de 09h, semântica de 00h da piscina, consulta agregada fora da estadia e calendário de aba aberta atravessando meia-noite seguem com decisão ou teste pendente. R-018 continua aberto para a janela entre validação e gravação.
- **R-001, R-006 e R-008 permanecem abertos.** A contenção de rede do executor unitário não comprova a do navegador/Next/API. Publicação segue bloqueada na H2.P.2; stack Supabase completa, CI descartável, proteção da main, build e controles de produção permanecem como gates. [Matriz H3](H3_MATRIZ_TESTES.md)

## Consolidação local de 15/12/2026

O risco alto H3.1D permanece aberto conforme [investigação](H3_1D_ISOLAMENTO.md). Recomenda-se restringir a titularidade por `stay_id` validado e manter linhas administrativas sem vínculo sob controle da recepção até decisão explícita do hotel. A regularização de registros antigos e a política de links dependem dessa decisão.

Os resultados históricos H2.1 e H5.B.1 foram preservados. O replay conjunto das 32 migrations e a recuperação integral de serviços e privilégios ainda não foram demonstrados neste ambiente. O código consolidado passou TypeScript, ESLint e 340 testes Vitest em 48 arquivos. Ver [checkpoint](../../IA_ESTADO.md).

## Reavaliação integrada — 15/12/2026

- **R-031 · Corrigido no candidato local quanto à titularidade.** O hotel aprovou escopo por `stay_id`. Consultas e alterações de hóspedes exigem vínculo validado. Reservas administrativas sem vínculo permanecem com a recepção e ocupam o horário. Dois tokens de estadias distintas no mesmo apartamento foram exercitados no navegador. Testes de actions cobrem rejeição de troca de linha alheia ou sem vínculo. Links válidos compartilhados da mesma estadia continuam conferindo o mesmo acesso. Revogação individual depende de política futura do hotel.
- **R-032 · Parcialmente mitigado.** Jornadas locais e testes temporais existentes passaram. Comportamento em operação real, relógios dos dispositivos e janela de validação/gravação exigem acompanhamento no piloto.
- **R-026 · Parcialmente mitigado.** Replay das 32 migrations e API PostgREST passaram em PostgreSQL descartável. O agendamento de pg_cron foi simulado. Stack Supabase completa e recuperação integral de serviços e ACLs seguem sem comprovação integrada.
- **R-001, R-006, R-008 · Abertos.** Publicação, proteção da main, tratamento da credencial histórica e controles dos dois projetos Vercel exigem verificação autorizada. CI remota e aceite do SHA ainda ausentes. A segurança operacional depende de backup restaurável e janela controlada.
- **Risco operacional · Aberto.** H5 requer ensaio de recuperação e contingência, supervisão e aceite da recepção. H6 requer autorização específica. Não há evidência de configuração ou dados hospedados neste ensaio.

## H5 — reavaliação de publicação — 15/12/2026

- **R-001/R-006 · Abertos.** A credencial histórica não consta no candidato, mas permanece no histórico público. Solicitar rotação ao responsável. A main retornou `protected: false` e o detalhe de proteção retornou 403. Configurar proteção e checks mediante autorização.
- **R-008 · Bloqueante para push.** Em piscina, Git conectado e build Automatic, sem Deploy Hooks visíveis. O segundo projeto e os escopos de variáveis não foram comprovados. A regra versionada bloqueia a branch nominal para deploys Git quando lida pelo projeto. Verificar ambos os projetos e integrações antes do push e PR.
- **R-026 · Parcialmente mitigado.** Restauração PostgreSQL sintética em cluster separado passou, incluindo comparação de ACLs, papéis, políticas e dados e retorno ao estado pré-cutover. Cron real, Auth, Storage e restauração integral do Supabase permanecem pendentes.
- **R-031 · Mitigado localmente.** Titularidade por stay_id validado e regressões aprovadas. Links compartilhados da mesma estadia continuam conferindo acesso conforme o modelo.
- **R-032/R-018 · Acompanhar no piloto.** Manter janela controlada, drenagem de transações e atendimento manual. A compatibilidade e a existência de conflitos no banco hospedado permanecem desconhecidas.


### H5 — evidência atual

- **R-008 · Bloqueante.** Em piscina, Production acompanha main e serve o domínio público. Preview acompanha branches e há variáveis All Environments. A ausência de hooks foi observada nesse projeto. O segundo projeto segue sem acesso e sem comprovação de isolamento. A regra nominal em vercel.json não comprova sozinha o comportamento de ambos os projetos.
- **R-001/R-006 · Abertos.** Main ainda sem proteção comprovada. Credencial histórica de login da recepção permanece no histórico; verificar validade e coordenar rotação autorizada.
- **R-026 · Parcial.** Workflow descartável preparado e validado estaticamente. Supabase completo, cron real e restauração integrada ainda sem execução. O ensaio de restauração do banco não comprova recuperação dos serviços hospedados.

- **R-008 · Complemento.** Os status históricos apontam o segundo projeto para `luis-projects-009ade49/agendamentos-piscina-academia`. O painel direto retornou 404 nesta sessão. Conta, domínio atual e configuração precisam de confirmação pelo responsável.

### H5 — decisão vigente do PR #69

R-026 aceito localmente. Na restauração física apenas id, inserted_at e updated_at de _realtime.extensions e _realtime.tenants e updated_at de _realtime.feature_flags podem variar, mantendo as demais colunas associadas por linha e as permissões. A restauração lógica continua com as limitações do [inventário anterior](https://github.com/luisdienstmanntd/Reservas-Piscina-Academia/pull/69#issuecomment-7770924049), incluindo perda do histórico da sonda. Diferenças adicionais bloqueiam o gate operacional. Serviços hospedados permanecem fora desta evidência.

R-001, R-006 e R-008 continuam abertos para implantação. Exigir proteção da main, rotação comprovada, invalidação de sessões e isolamento de previews antigos nos dois projetos antes da publicação.
