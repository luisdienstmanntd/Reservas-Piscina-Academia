# H5.B.1 — checkpoint de execução parcial

A atividade não está concluída nem aprovada. Estado inicial e hash da migration registrados em H5B1_ESTADO_INICIAL.md; 37 hashes anteriores conferidos sem divergências.

## H5.B.1A
ESLint geral aprovado após comentário de exceção local à única linha CommonJS necessária no preload tests/auditoria/sem-rede.cjs. Em container com rede none, Socket.connect e fetch continuam rejeitados. O preload não é sandbox geral.

## H5.B.1B — diagnóstico
O formulário diz Nome dos hóspedes e não solicita quantidade no cinema. A Server Action grava pax nulo para cinema, e constraint original exige pax nulo. Portanto não está demonstrado que uma linha equivale a uma pessoa; o candidato H5.B que conta linhas NÃO satisfaz D09. Registros legados não podem receber quantidade inventada. Código e migration candidatos não estão aptos a publicação. A modelagem e a implementação ainda precisam ser feitas.

## Restante
D08, D10 e D11, histórico de ciclos, transferências, ocupação, matriz de pizza, permissões efetivas, concorrência e gates finais ainda não foram concluídos nesta etapa. H5.B histórica continua PARCIAL. Os resultados de 300 testes e cinco cenários de 30 repetições são anteriores e não demonstram D09. Nenhum ambiente hospedado acessado.

Próxima ação exata: preservar em cópia verificável a migration candidata, escrever testes RED para ocupação por pessoas e tratamento explícito de dados legados desconhecidos; em seguida implementar D09 e continuar D08–D11, testes de segurança e gates. Não aplicar migration em produção.

## Checkpoint posterior — execução funcional local

As seções anteriores registram o início e são históricas. Cinema agora solicita pax e o banco calcula pessoas; legados nulos são preservados e impedem novas inscrições até regularização. Reabertura de vinho e pizza mantém inscrições canceladas e ciclos; transferências e mudanças de horário gravam eventos de antes/depois. A interface consulta o estado novamente após mutações de ocupação. Ver arquivos H5B1 específicos para evidências e limites.

PostgreSQL descartável sem rede: replay das nove migrations de experiências e candidata, oito scripts funcionais aprovados; legado sintético preservado. 30/30 grupos concorrentes e 30/30 sessões independentes; teste de snapshot REPEATABLE READ identificou 4/3 antes e erro de serialização com 2/3 depois. Isso não conclui a matriz de concorrência nem demonstra cutover seguro.

Suíte anterior: TypeScript, ESLint e 313/313 Vitest em 44 arquivos aprovados; execução anterior apresentou um timeout em teste da recepção e posterior repetição passou sem aumento de timeout. Gates após a última alteração estão em andamento ou serão registrados abaixo.

Pendências efetivas: auditoria especializada e matriz de privilégios completa; demais corridas e cutover; validação da reconciliação de respostas atrasadas com H3.1; E2E e Supabase completo em ambiente comprovadamente isolado; replay integral das 30 migrations quando factível; plano de regularização dos dados reais sujeito a autorização. Não publicar, não homologar definitivamente e não inferir compatibilidade com a linha da recepção.

## Gates após ajuste do histórico

TypeScript e ESLint geral aprovados; Vitest 313/313 em 44 arquivos. git diff --check aprovado e verificação adicional de whitespace dos arquivos novos e modificados sem ocorrências. As nove migrations de experiências e candidata foram aplicadas em banco limpo, com oito scripts de regressão aprovados; isso não substitui a reprodução integral das 30 migrations. Nenhum teste E2E ou Supabase completo foi executado.

## Retomada — 15/12/2026

Os dois checkouts tinham o mesmo HEAD e os 223 arquivos do manifesto de transferência idênticos. O worktree em .codex é o ambiente ativo; o checkout em Documents/GitHub permanece retrato preservado, sem sincronização automática. Foi retomada a matriz concorrente após sua interrupção anterior, em banco sintético novo e sem rede. As 30 migrations originais continuam intactas.

## Retomada — evidências adicionais

Em banco descartável, redução, cancelamento individual, cancelamento de sessão e edição de pax passaram em 30/30 corridas cada; o cancelamento individual foi exercitado por UPDATE privilegiado sintético, não pela RPC no fluxo completo. O caso de snapshot antigo REPEATABLE READ passou em 30/30 após a proteção. Cutover: um snapshot anterior foi rejeitado por serialização e um lock de leitura bloqueou a migration até commit; não equivalem a todas as combinações.

A corrida de transferência revelou e reproduziu inscrição de vinho na data antiga; a migration candidata agora revalida após a trava a sessão de vinho e o marcador de transferência de pizza. Os ensaios de vinho e pizza passaram: inscrições simultâneas, cancelamento, reabertura e transferência, um ensaio por combinação. O replay de nove migrations das experiências e a candidata atual com oito regressões SQL passou. Migration SHA-256 `73875c6c477c89876b87fc9e6fa67ebaa740d72a740cbe78ca3a447dc6962c0f`.

Limitações reais: auditoria completa de segurança e permissões/RLS; todos os cenários de cutover, rollback e concorrência; reprodução das 30 migrations completas; integração com a linha H3.1 e respostas atrasadas; E2E e Supabase completo; tratamento dos dados legados reais mediante autorização. H5.B.1 ainda não está homologada, e nenhum uso em produção foi autorizado.

Gates após a última correção SQL: TypeScript aprovado, ESLint geral aprovado, Vitest 313/313 em 44 arquivos. PostgreSQL descartável, sem rede; nenhuma operação hospedada. O resultado segue PARCIAL até os bloqueios listados serem resolvidos.

## Encerramento das verificações locais — 15/12/2026

Aceite funcional preliminar do proprietário registrado. A imagem Supabase PostgreSQL 17, descartável e sem rede, permitiu aplicar as 30 migrations originais e a candidata; nove regressões SQL passaram. Atualização legada sintética preservou pax nulo e bloqueou inclusão. Falha induzida reverteu a migration preservando o registro original. Recuperação de public foi ensaiada com hashes de inscrições e eventos iguais; ACLs padrão administrativas foram excluídas após falha de privilégio, de modo que a recuperação integral permanece na homologação integrada.

Foram encontrados grants padrão excessivos de service_role: TRUNCATE em tabelas operacionais, mutação direta do marcador e EXECUTE da função interna de trava. Corrigidos por revogação explícita na candidata; verificações com roles locais e regressões passaram. A RPC h5b_cancel_booking foi testada com revisões correta, desatualizada e repetida nas três experiências e em 30 corridas concorrentes como service_role. Testes de interface e Server Actions usam mocks, não equivalem à Data API real.

Testes focados: 31/31 em cinco arquivos. Baseline funcional já executada: TypeScript e ESLint aprovados, Vitest 313/313 em 44 arquivos. Como a mudança final ocorreu apenas na migration, foram repetidos os gates SQL e de permissões afetados; os demais resultados permanecem os anteriores. As 30 migrations originais seguem sem alteração. Migration atual SHA-256 `70e1417764bd25d00c0190ada1be3a938b8eb2dfe02d5d381a9e6d16dd32278f`.

Parecer: evidência local funcional e de PostgreSQL ampliada, com limitações; não se declara segurança integral nem homologação integrada. Permanecem para a consolidação/roadmap original: recuperar H2.1–H3.1 e reconciliar as versões e respostas atrasadas; testar API, autenticação e navegador/Supabase completo sob isolamento comprovado; validar backup/restore integral incluindo ACLs e serviços; aprovar procedimento de regularização dos dados reais desconhecidos antes da publicação. Nenhuma consulta a dados reais ou operação hospedada foi feita.
