# H2.P — Preparação local e bloqueio de publicação

**Dois commits locais concluídos. Push e PR bloqueados pela condição de segurança.** Nenhuma ref remota foi criada, nenhum workflow foi disparado manualmente e nenhum deploy, migration ou consulta hospedada foi iniciada. As quatro cópias antigas ficaram fora da execução.

- Destino confirmado para fetch e push: `https://github.com/REPOSITORY_OWNER/Reservas-Piscina-Academia`.
- Base `main`: `600659358b5e0ee7de208ffdaa651fe95dbf4e95`.
- Branch local `homologacao/h21-reservation-interlock`, HEAD `76de4978717edb6bd083a0b4f0b353c2f825afdf`.
- Commit funcional `bc49587a9e980928423d3a6fe8f57ce82d2a547d`, documentação `76de4978717edb6bd083a0b4f0b353c2f825afdf`. Identidade técnica local não pessoal e sem alteração da configuração global do Git.
- Migration `20261213223639_reservation_slot_interlock.sql`, SHA-256 `2ECE43D855B3698C3C1DBF521DC39293BD93E012694650FE384FC08BB419376B` conferido no arquivo e no blob. Comparação byte a byte das 30 migrations originais aprovada.

## Pacote local

Commit funcional: `src/app/actions/reservations.ts`, migration incremental, `tests/integration/retention.test.ts` e `tests/regression/reservation-slot-interlock.test.mjs`.

Commit documental: `docs/homologacao/RESERVATION_SLOT_INTERLOCK.md`, `docs/homologacao/H2_1R_CONFLITOS_LEGADOS.sql`, `productlog.md` e `tests/regression/README.md`. As duas mudanças somam 8 arquivos, +446/−4 linhas. A consulta legada foi incluída como roteiro futuro, sem ser executada.

A inspeção por lista permitida, revisão de conteúdo e busca de padrões nos novos arquivos/linhas não detectou o literal histórico, novos segredos ou caminhos pessoais. Os valores das fixtures sintéticas já rastreadas foram mantidos. AGENTS, IA_ESTADO, histórico de auditorias, CI proposta, texto do PR, caches, binários, logs, arquivos .env e artefatos de laboratório ficaram locais.

## Gates vinculados ao pacote

Node 22.22.0 e Vitest 3.2.7, dependências instaladas offline, namespace sem egress e guards do ambiente aprovados. TypeScript, ESLint e **Vitest 264/264 em 37 arquivos** executados nesta etapa com saída 0. A normalização posterior do EOF do runner removeu apenas a linha em branco, seguida de `node --check`. O `git diff --check` apontou linha vazia final no runner e na migration; o runner foi normalizado e a exceção de `blank-at-eof` foi aplicada somente à checagem da migration, para preservar seu hash aprovado. As verificações estritas para todos os outros arquivos passaram.

Integração 10/10, runner permanente, cutover e centenas de concorrências são evidências históricas das etapas anteriores. Não foram reexecutadas nesta etapa.

## Por que o push continua bloqueado

- A CI versionada dispara em push para main e em pull_request. Ela verifica dependências, TypeScript, ESLint e testes, sem referenciar secrets de produção. O keep-alive usa secrets da configuração do banco, mas tem somente schedule e workflow_dispatch. Nenhum gatilho de deploy ou migration foi encontrado nesses dois workflows. A CI histórica de main passou; o keep-alive agendado observado também passou. [CI histórica](https://github.com/REPOSITORY_OWNER/Reservas-Piscina-Academia/actions/runs/44111551074) · [Keep-alive histórico](https://github.com/REPOSITORY_OWNER/Reservas-Piscina-Academia/actions/runs/49066251493)
- O GitHub registra dois contextos Vercel aprovados no SHA base e tem registros de **Preview** para ambos no mesmo SHA histórico de branch, `621e403f5c0a29897d2ef25db0a595558818415c`. Os projetos aparecem como `piscina` e `agendamentos-piscina-academia`. Não há configuração Vercel versionada para a branch candidata. Metadados públicos não permitem verificar os controles Git, Preview e variáveis nos dois projetos ou os demais hooks. Não se pode inferir desativação dos deploys nem isolamento do banco. A integração Vercel pode implantar automaticamente a cada push ou PR. [Integração GitHub da Vercel](https://vercel.com/docs/git/vercel-for-github)
- **Ação necessária:** obter evidência, sem expor valores de secrets, de que ambos os projetos excluem a branch `homologacao/h21-reservation-interlock` e seus eventos de PR da criação de deploys/preview. Conferir Production Branch, configurações Git/Preview, filtros por branch, Deploy Hooks e outras integrações por push/PR. Verificar o escopo das variáveis de preview e excluir a possibilidade de apontar para o banco de produção. Mudança de configuração exige autorização própria. Sem comprovação, não criar a ref remota nem abrir PR. Branch candidata ainda não tem checks remotos.

## Próximo checkpoint

Verificar a exclusão de deploy/preview e os efeitos hospedados, revalidar a SHA da main e a ausência de ref concorrente. Preservar a condição de autorização antes de qualquer push. Os commits locais já existem e podem ser inspecionados pelo SHA. O stack Supabase completo, a revisão da CI descartável e a decisão sobre proteção da main continuam pendentes. Nenhuma autorização desta etapa permite merge, deploy, operações hospedadas ou H3.
