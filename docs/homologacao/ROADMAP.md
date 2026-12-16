# Roadmap de homologação

Referência inicial em `600659358b5e0ee7de208ffdaa651fe95dbf4e95`. Leia o [diagnóstico H0](H0_DIAGNOSTICO.md) para riscos e evidências. Consulte o [productlog](../../productlog.md) para decisões históricas. Cada etapa requer autorização, SHA fixado, registro de comandos e resultados e aceite antes de avançar.

## H0 — Recuperar contexto

**Encerrada em 13/12/2026.** Git local e remoto, leitura estática, testes inventariados e CI histórica vinculada ao SHA. Evidência de execução em produção e homologação seguem pendentes.

## H1 — Reproduzir a base e validar isolamento

**Aprovada para baseline e contenção temporária em 13/12/2026.** Node 22.22.0, npm 10.9.4 e instalação offline. TypeScript, ESLint, 264 testes Vitest e 20 verificações de isolamento aprovados. Build bloqueado por download de fontes em tempo de compilação. A proteção foi aplicada ao executor H1. O gate de E2E e a verificação de identidade de um servidor/banco descartável continuam como condições para as fases com escrita. [Baseline](H1_BASELINE.md) · [Isolamento](H1_ISOLAMENTO.md) · [Riscos](REGISTRO_RISCOS.md)

## H2 — Banco e segurança em instância descartável

**Auditoria concluída em 13/12/2026. Banco reprovado para homologação.** Perfil PostgreSQL 17.12/PostgREST 13.0.4 com 60 execuções positivas de migration (30 por cluster). Falha real de integridade em C04/C05 e de exclusão de pizza sem sessão. Integração original: três aprovados, sete falharam em seed. Consulte o [relatório H2](H2_BANCO_DADOS.md) e os [riscos](REGISTRO_RISCOS.md).

**Checkpoint de correções, sujeito a nova autorização.** Primeiro garantir exclusão mútua de bloqueio, criação e troca no banco e rodar as 30 repetições de cada regressão. Corrigir a fixture de retenção separadamente, rodar integração original e confirmar política sem alterações. Com regra do hotel aprovada, encaminhar exclusão de pizza e limite/exceção de capacidade. Validar novamente o stack local completo quando disponível. Não avançar para liberação com falhas críticas abertas.


- Após autorização para migrations locais, verificar instalação limpa e atualização de schema com dados sintéticos legados. Confirmar grants/RLS, service role, funções, cron, chaves e conservação dos registros. Testar retenção no limite 365/366 e o marco de balcão quando não houver check-out.
- Executar integração existente e adicionar regressões específicas para concorrência de slot e apartamento, bloqueio × reserva, troca concorrente, falha de troca e liberação após cancelamento; confirmar exclusão/consulta indevida negada por papel e por estadia.
- **Aceite.** Ocupação consistente, ausência de bloqueio ativo coexistindo indevidamente com reserva ativa, auditoria coerente e nenhum acesso além do papel. Qualquer falha fica ligada ao SHA e deve ser corrigida e novamente verificada.

## Plano de execução da H2 para aprovação

1. **Preparar o banco descartável.** Fixar SHA e versões do PostgreSQL/Supabase CLI. Preparar localmente as imagens e ferramentas por origem e digest verificados. Subir uma instância vazia, identificada para a execução, sem link remoto, sem volumes antigos, com rede interna. Validar origem/porta e identidade da instância antes de qualquer escrita. Armazenar só fixtures e evidências sem segredos.
2. **Reproduzir schema limpo e atualização.** Com autorização para migrations locais, aplicar a sequência em banco descartável vazio. Em uma segunda instância ou após reinicialização autorizada, usar fixtures sintéticas representativas do schema legado e conferir atualização sem perda de registros, cancelamentos ou vínculos. Conferir pg_cron local e rotinas por relógio injetado. Coletar diferenças de schema, grants e índices com detalhes redigidos.
3. **Executar matriz de integridade e autorizações.** Correr os dez testes de integração existentes e verificar regras de leitura/escrita da role anônima, autenticada e do servidor em base local. Cobrir o dia 365/366 de retenção, limite por instalação/apartamento, bloqueio versus reserva/troca e histórico após cancelamento. Usar barreiras entre duas conexões para reproduzir a concorrência, sem depender de `sleep` como sincronização. Registrar o estado final e reprovar se houver slot bloqueado coexistindo indevidamente com reserva ativa.
4. **Checkpoint.** Entregar SHA, versões, ordem das migrations, resultados por cenário e riscos atualizados. Uma correção de código/schema identificada na H2 precisa de autorização expressa antes de implementação. Fechar somente com limites e permissões locais demonstrados e com lacunas discriminadas.

**Autorização necessária:** iniciar serviços locais descartáveis, aplicar as migrations versionadas **somente** nessas instâncias, inserir/alterar/excluir fixtures sintéticas, executar testes de integração de escrita e adicionar testes regressivos de infraestrutura se necessário. Autorizar explicitamente reset local se a instância precisar ser recriada. H2 não pressupõe acesso hospedado, dados reais, deploy, commit, push ou E2E com reservas.


## H2.1 — Corrigir concorrência e revalidar

**Aprovada localmente em 13/12/2026.** C04 e C05 saíram de 30/30 falhas cada para 0/200 em cada. Instalação limpa e legado com 31 migrations, equivalência dos schemas, retenção 7/7 e gates de código aprovados. A aplicação hospedada não foi alterada. [Correção](H2_1_CORRECAO_CONCORRENCIA.md) · [Regressões](H2_1_REGRESSOES.md)

**Checkpoint de revisão e publicação futura.** Revisar a migration e o roteiro de reversão, ensaiar a stack Supabase completa, definir janela com controle de escritas, e verificar conflitos legados somente se houver autorização. Se existirem, obter decisão por chave antes de aplicar. Publicar somente com autorização explícita, revalidar os cenários afetados e manter as decisões de pizza/vinho, privacidade, build, proteção da main e exposição de credencial abertas. H3 segue independente e depende de autorização.


## H2.1R — Revisão e preparação pré-commit

**Revisão concluída em 13/12/2026.** Branch local `homologacao/h21-reservation-interlock`, sem commit. Teste C04/C05 versionável preparado, gate de Supabase completo bloqueado por engine Docker indisponível e 20/20 execuções focadas do teste que havia excedido timeout. [Relatório](H2_1R_REVISAO_TECNICA.md) · [Consulta futura de conflitos](H2_1R_CONFLITOS_LEGADOS.sql)

**Checkpoint ainda aberto.** Obter autorização para provisionamento da stack local, executar a nova regressão com banco e API descartáveis, e validar drenagem de transações/locks no cutover. Selecionar explicitamente os arquivos candidatos para revisão de commit. Consultas a produção, publicação e H3 dependem de autorização separada.


## H2.1V — Validação final

**Concluída e reprovada para publicação em 13/12/2026.** Runner permanente comprovado em RED/GREEN. Atomicidade demonstrada na instalação e em falhas locais. Cutover com snapshot anterior em Repeatable Read/Serializable confirmou seis incompatibilidades. Supabase completo bloqueado sem engine Docker. [Validação](H2_1V_VALIDACAO_FINAL.md) · [Cutover](H2_1V_CUTOVER.md) · [Infraestrutura](H2_1V_INFRAESTRUTURA.md)

**Próximo checkpoint condicionado.** Autorizar correção mínima de cutover e repetição dos cenários em base descartável. Verificar stack completa e treinar janela com pausa de mutações, drenagem de snapshots, backup restaurável, locks limitados, observabilidade e contingência. Não promover o pacote atual. Commit, push, PR, inspeção hospedada e H3 aguardam autorizações explícitas próprias.


## H2.1V.1 — Corrigir snapshots anteriores à instalação

**Aprovada localmente em 13/12/2026.** A migration candidata passa a pré-carregar as chaves de reservas ativas e bloqueios vigentes antes de instalar os triggers. Os seis casos RED tornaram-se 180 rejeições `40001` sem estado incompatível. As 17 verificações de cutover, as disputas C04/C05, a comparação de schema/legado e os gates de código e integração passaram. [Correção, matriz e custos](H2_1V1_CORRECAO_CUTOVER.md)

**Checkpoint ainda aberto.** Validar o stack Supabase completo em ambiente descartável. Revisar a janela para pré-carga e upgrade de lock, manter os requisitos de backup, pausa, drenagem e monitoramento, e preservar o bloqueio de mutações se houver reversão. Mudanças no sistema, commit, push, PR ou H3 aguardam autorização própria.


## H3 — Validar piscina e academia

**H3 local autorizada em 13/12/2026 e diagnóstico encerrado.** A H3 pôde ocorrer antes do desbloqueio da publicação e do gate de Supabase completo. Foram comprovados três defeitos locais no candidato. A homologação funcional permanece pendente. [Matriz H3](H3_MATRIZ_TESTES.md) · [Segurança funcional](H3_SEGURANCA_FUNCIONAL.md)

**Roteiro para completar o aceite, condicionado a nova autorização.** Depois de corrigir os bloqueadores e fixar o SHA, preparar navegador, Next e banco descartável na mesma contenção. Usar identidade verificável do servidor, JWT/fixtures sintéticas, bloquear egress e redirect externo e substituir a senha literal do E2E por variável exclusiva de teste. Obter permissão específica para ajustes da infraestrutura de testes e escrita de fixtures. Conferir sessão real da recepção, token ausente/vencido, duas estadias, corrida com bloqueio e troca, 09h e meia-noite da piscina, 00h e 23h da academia, autor de cancelamento, limpeza e mobile. A aprovação exige que nenhuma ação de hóspede ultrapasse seu escopo e que nenhuma interação deixe conflito ou dado de teste fora da instância descartável.



- Atualizar E2E com fixtures isoladas, datas determinísticas, seletores atuais e limpeza, mediante autorização. Cobrir recepção e hóspede, emitir link, expiração, mesmo navegador com sessão da recepção, alteração, cancelamento, calendário em fusos distintos, indisponibilidade, WhatsApp manual e histórico.
- Piscina: conferir 09h compartilhado na recepção, fim do turno, 00h e 01h. Academia: conferir 00h e 23h e coexistência com piscina para o mesmo apartamento. Rodar desktop e celular.
- **Aceite.** Fluxos completos repetíveis, sem conflito, vazamento entre estadias ou regressão de navegação e sem chamadas externas de teste.

## H4 — Validar as três experiências na recepção

- Cinema: cinco linhas, hóspedes, edição, conflito, mudança de data e exclusão. Vinho: hóspedes e externos, contato e pax; pizza: adultos, crianças, cortesia, preço e contato. Rodar concorrência de linha, mudança para dia ocupado e exclusão em duas sessões. Conferir UI em 320 e 1440 px.
- Responsável do hotel aprova lotação rígida ou exceção autorizada, abrangência do histórico e retenção dos contatos/observações. Formalizar os casos aceitos de excesso e auditar a implementação. Testar falha do banco e restauração em dados sintéticos.
- **Aceite.** Operação íntegra e limites aprovados sustentados por testes. Cinema, vinho e pizza permanecem no escopo da recepção até decisão explícita de ampliar o acesso.

## H5 — Piloto da recepção

- Com autorização, selecionar SHA candidato e ambiente de homologação dedicado, confirmar mapeamento de deploy, paridade do schema, rollback e observabilidade. Executar piloto com dados sintéticos e roteiro assinado pela recepção. Validar fila, alertas, bloqueios, atendimento manual e plano de contingência quando a conexão cair.
- **Aceite.** Responsável operacional aprova os fluxos; pendências de segurança, integridade e privacidade resolvidas; rollback ensaiado; status de CI e suítes obrigatórias publicados para o SHA candidato.

## H6 — Liberar aos hóspedes

- Mediante autorização separada, publicar o SHA aprovado, verificar a correspondência entre alias oficial e release e iniciar liberação controlada de piscina/academia. Acompanhar falhas de acesso, perda de histórico, conflito e atendimento manual durante janela acordada.
- **Aceite.** Recepção aprova a operação e o responsável do hotel autoriza ampliar a liberação. Em caso de conflito de dados, falha de autorização ou indisponibilidade fora do limite acordado, interromper expansão e executar contingência autorizada.

## Checkpoint de retomada após H3

1. Autorizar H3.1 e corrigir ordem das respostas da grade, mensagem de perda de confirmação e formato de horário. Promover as quatro asserções RED para testes regulares e observar a baseline de 264 unitários e dez integrações no próximo candidato.
2. Resolver titularidade, vigência, revogação e escopo dos links/reservas de balcão e as fronteiras de horários da piscina. Decidir mudanças de fluxo em escopo próprio. Comprovar jornadas completas, negativas de autorização e operação mobile em stack descartável com rede contida.
3. Antes de qualquer publicação, manter H2.P.2 aberta até comprovar o isolamento dos dois projetos Vercel, com configurações e escopos revisados. Antes da homologação final, manter também o gate de Supabase completo, CI descartável, build, proteção da main, tratamento da credencial histórica e requisitos de rollout/cutover. A H3 não modifica esses gates.
4. H4, piloto e liberação aos hóspedes seguem sujeitos a autorização e aos aceites já registrados.

## Checkpoint após H3.1

- D01, D02 e D03 foram corrigidos localmente e validados em Vitest isolado. TypeScript e ESLint aprovados; suíte completa 291/291, com os testes originais da recepção preservados. Detalhe e limites em [H3_1_CORRECOES.md](H3_1_CORRECOES.md).
- **Próximo passo:** revisão independente do diff e dos testes. Manter H3 aberta para isolamento de reservas sem vínculo, vigência/revogação de links e fronteiras temporais. Não iniciar H4, publicar ou usar serviço hospedado sem autorização própria.
- E2E e integração com PostgreSQL/PostgREST só avançam quando houver fixtures sintéticas, ambiente descartável e contenção de rede comprovados; builds e CI remota ainda não foram validados para este SHA.

## Consolidação local de 15/12/2026

H4 possui as decisões D01 a D11 e testes locais das experiências, incluindo capacidade por pessoas no cinema, excesso informado em vinho e pizza, cancelamento lógico e histórico de transferências. A evidência de casa cobre cenários SQL específicos. Falta o aceite integrado do roteiro H4, com interface em 320 e 1440 px, duas sessões e banco descartável. Ver [H5.B.1](H5B1_RELATORIO_FINAL.md).

H5 permanece condicionado ao piloto autorizado, identidade do candidato, observabilidade, contingência, recuperação ensaiada, CI e suítes obrigatórias. O risco [H3.1D](H3_1D_ISOLAMENTO.md) permanece aberto. H6 requer autorização separada e acompanhamento da liberação conforme o roteiro acima. Nenhuma nova fase foi estabelecida.

## Resultado integrado — 15/12/2026

- **H3 · Aprovada localmente.** Regra de titularidade aprovada pelo hotel implementada por `stay_id`. API/PostgREST e navegador local verificaram duas estadias simultâneas, disponibilidade sem acesso às linhas alheias e reserva de academia. A negativa de troca de outra estadia e de linha sem vínculo é coberta pelos testes de actions. A jornada de piscina recepção → link → hóspede → reserva passou. As fronteiras e respostas atrasadas têm cobertura unitária. Vigência e revogação de links continuam limitadas ao modelo existente.
- **H4 · Aprovada nos fluxos locais ensaiados.** Cinema, vinho e pizza passaram pelo roteiro de navegador da recepção em 1440 e 320 px. Configuração, cadastro, edição, exclusão e campos específicos verificados. Correção de contenção horizontal da tabela validada no celular. Regressões SQL locais cobrem capacidade, histórico, reabertura, permissões e cancelamento. Corridas históricas H5.B.1 continuam vinculadas aos hashes das migrations preservadas.
- **H5 · Pendente.** Com autorização específica, fixar o SHA e validar CI, stack Supabase completa, backup e restauração incluindo ACLs e serviços, política de retenção D07, proteção da main e controles de deploy dos dois projetos Vercel. Ensaiar cutover com pausa de escritas, drenagem de snapshots e rollback. Só iniciar piloto com dados sintéticos, roteiro assinado, alertas e contingência manual após esses gates.
- **H6 · Pendente.** Exige aceite do piloto, autorização do hotel e publicação controlada do SHA aprovado. Conferir alias e versão, monitorar erros, conflitos e atendimento manual. Suspender a expansão diante de falha de autorização ou integridade.

### Sequência de publicação condicionada

1. Revisar o diff local, preservar hashes e criar o commit somente com autorização. Confirmar a main remota e o destino, validar proteção de branch e isolamento de previews em ambos os projetos Vercel. Autorizar push e PR separadamente. Conferir CI para o SHA exato antes de qualquer merge autorizado.
2. Em Supabase de homologação autorizado, validar migrations e permissões reais, cron, backup e restauração integral, além das regressões. Preparar janela de produção com backup restaurável, pausa de escritas, drenagem, limites de lock e plano de reversão. Aplicar migrations em ordem apenas mediante autorização e mantendo escritas pausadas até validação.
3. Com autorização de deploy, configurar variáveis no ambiente apropriado sem expor valores, reconstruir o artefato com o ambiente correto e conferir SHA e alias dos projetos. Validar logs redigidos e roteiro sintético antes do piloto. Reverter conforme plano se os gates falharem.
4. Registrar aceite da recepção e autorização separada para H6. Liberar links gradualmente, acompanhar indicadores e manter contingência disponível.

O laboratório simulou apenas o agendamento de pg_cron e usou roles e JWT sintéticos. A publicação e a operação hospedada não foram executadas. Ver [estado](../../IA_ESTADO.md) e [riscos](REGISTRO_RISCOS.md).

## H5 — preparação final — 15/12/2026

O ensaio PostgreSQL local restaurou o candidato e a imagem lógica pré-cutover em outro cluster, comparando dados sintéticos, ACLs, papéis, políticas e privilégios padrão. O agendamento cron foi simulado e os papéis não tinham senhas. O Supabase completo, autenticação do serviço e cron real exigem runner isolado com contêineres. A CI da base passou, mas o SHA definitivo ainda não tem CI. A main aparece sem proteção no GitHub.

### Bloqueio de publicação da branch

O projeto Vercel piscina está em Automatic, sem Deploy Hooks visíveis. O painel do segundo projeto continua inacessível. A regra versionada de `git.deploymentEnabled` exclui a branch nominal conforme a [documentação Vercel](https://vercel.com/docs/project-configuration/git-configuration). Para autorizar o push, o responsável deve confirmar nos dois projetos o vínculo, diretório raiz, Production Branch, filtros Git, hooks, integrações externas e escopo de variáveis de Preview. Com autorização específica, aplicar controle preventivo nos painéis se necessário e confirmar o efeito para push e PR. Sem essa evidência, manter a branch apenas local.

### Ensaio e janela de implantação

1. Em ambiente Supabase descartável autorizado, aplicar as 32 migrations em instalação limpa e legado, verificar autenticação, permissões efetivas, execução real do cron, restauração de serviços e ACLs. Reutilizar os testes locais válidos. Registrar o SHA e os resultados do runner.
2. Preparar backup criptografado e verificação de restauração em ambiente isolado, incluindo schema, dados, papéis, políticas, permissões, configurações de Auth e objetos de Storage quando aplicáveis. Documentar responsáveis, retenção e janela de recuperação. O ensaio local cobre PostgreSQL, sem serviços gerenciados.
3. Com autorização futura para inspeção do banco alvo, executar [triagem somente leitura](H2_1R_CONFLITOS_LEGADOS.sql) antes do cutover. Conflitos ativos entre reserva e bloqueio impedem a migration. Quantidades desconhecidas de cinema permanecem desconhecidas e exigem regularização pela recepção antes de novas inscrições. Nenhuma consulta hospedada foi executada nesta etapa.
4. Pausar escritas e drenar transações/snapshots antes da migration. Conferir backup restaurável, limites de lock e janela. Aplicar migrations em ordem apenas após autorização específica. Validar schema, permissões, contagens e versão da aplicação antes de reabrir escritas.
5. Em falha, manter escritas pausadas, preservar evidências redigidas e restaurar o backup em destino isolado para verificação. Retomar o serviço somente após conciliar eventuais escritas posteriores e aprovar a versão de código compatível. A reversão em produção depende de autorização.

### Piloto e liberação

H5 exige CI do SHA definitivo, Supabase completo validado, restauração verificada, proteção da main e controles de deploy confirmados. Com ambiente dedicado, usar dados sintéticos e roteiro supervisionado de login, emissão de link, reservas, bloqueios, experiências, alertas e atendimento manual. Registrar aceite da recepção e responsáveis por incidentes. H6 exige autorização própria e acompanhamento de erros, conflitos e acesso; suspender a expansão diante de falha de integridade ou autorização.

### Checkpoint de versionamento H5

O candidato foi versionado localmente em `aa056f240d704ea162b1dd39d33b207921283edf`. O commit de continuidade subsequente preserva o código validado. A tentativa do CLI Supabase em cópia isolada terminou por ausência de Docker/Podman. O procedimento de restauração PostgreSQL passou em dois clusters. A validação completa de Supabase continua bloqueada.

A CI remota do candidato ainda não existe. O GitHub informou main sem proteção e acesso 403 ao detalhe. O projeto Vercel piscina está em Automatic, sem hooks visíveis. O segundo projeto não apareceu no escopo disponível. Manter push e PR bloqueados até comprovar os controles dos dois projetos. O workflow keep-alive só tem agendamento e execução manual e consulta o banco configurado. Não acioná-lo durante a homologação.


### Gate final H5

1. Proteger main por acesso administrativo, exigindo PR, check `TypeScript, ESLint e testes`, bloqueio de force push e exclusão. Zero aprovações obrigatórias permite manutenção individual. Conferir o check Supabase isolado após sua primeira execução válida e incluí-lo como obrigatório.
2. Confirmar nos dois projetos Vercel a exclusão da branch candidata e dos eventos de PR, o diretório raiz, hooks e escopo das variáveis. A regra versionada depende de ser interpretada por ambos. Sem comprovação, manter push e PR suspensos.
3. Após comprovação, publicar a branch e abrir PR draft. Executar CI do candidato e verificar o gate Supabase. Confirmar recuperação de banco, serviços e permissões com dados sintéticos. O workflow preparado ainda não foi executado.
4. Permanecem os gates operacionais já descritos neste roadmap. Merge, implantação hospedada e piloto exigem autorização própria.

### H5 — sequência vigente após o aceite local do PR #69

1. Conferir o SHA revisado. Exigir PR e os checks "TypeScript, ESLint e testes" e "Homologação e recuperação operacional" na main. Bloquear exclusão e force push. Manter "Comparação de igualdade integral" visível e independente. A falha estrita mantém o workflow vermelho.
2. Antes de integrar, comprovar rotação da senha histórica da recepção, invalidar sessões antigas e retirar acesso público dos previews antigos em ambos os projetos. Conferir aliases, hooks, diretórios, variáveis isoladas e impedir publicação automática durante a janela.
3. Após autorização, validar backup criptografado restaurável, serviços externos aplicáveis, conflitos legados e ocupação desconhecida de cinema. Bloquear inscrições até regularização documentada. Pausar escritas, drenar transações, aplicar somente versões pendentes autorizadas em ordem e validar permissões, contagens e cron. Publicar apenas a versão aprovada em janela controlada. Em falha manter pausa e seguir a recuperação descrita acima.
4. Piloto supervisionado da recepção em ambiente dedicado com dados sintéticos. Conferir login, link, reservas, bloqueios, experiências, alertas e contingência manual. Interromper por falha de autorização ou integridade. Registrar aceite da recepção antes de qualquer expansão autorizada.
