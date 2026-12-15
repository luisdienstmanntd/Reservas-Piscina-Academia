# H2 — Auditoria do banco de dados

Data 13/12/2026. Base `600659358b5e0ee7de208ffdaa651fe95dbf4e95`, HEAD destacado no checkout de auditoria. **Execução da H2 APROVADA com limites declarados; parecer técnico REPROVADO para homologação do banco.** A concorrência permite coexistência indevida de reserva e bloqueio.

## Parecer por área

- **Instalação limpa APROVADA** no perfil PostgreSQL 17.12 com extensão nativa pré-instalada, 30/30 migrations. A tentativa de PostgreSQL puro sem extensão previamente instalada teve 6 aprovações, uma falha e 23 não executadas.
- **Atualização de legado APROVADA** no perfil ensaiado, 30/30, quatro verificações complementares aprovadas. Na última repetição, a soma dos tempos SQL foi 312 ms na instalação limpa e 344 ms na atualização, sem contar bootstrap. Dumps finais dos schemas public, analytics e extensions idênticos após remover somente os marcadores aleatórios de pg_dump. As fixtures atravessaram os checkpoints de schema inicial, estadia, soft delete, auditoria, FK, retenção antiga, piscina compartilhada, bloqueio, contato e experiências.
- **Segurança PARCIAL** — 18 verificações SQL de permissão aprovadas na matriz local. Supabase CLI completo e autorização de jornadas da aplicação permanecem pendentes.
- **Concorrência REPROVADA** — 60 falhas de integridade, 30 em C04 e 30 em C05. Consulte as 363 execuções dos cenários C01–C15, mais duas verificações de escopo SQL em C16–C17.
- **Histórico e retenção PARCIAL** — dez verificações SQL diretas aprovadas. Sete testes de integração originais pararam na fixture.
- **Experiências PARCIAL, com defeito confirmado em pizza sem sessão.** A regra de capacidade e a política de exclusão precisam de decisão. Cinema e vinho tiveram movimento e exclusão funcional no banco local.
- **Cobertura PARCIAL** — três testes originais de integração passaram e sete falharam pelo mesmo setup; consultas SQL complementaram a cobertura, sem substituir E2E ou dar crédito às sete asserções bloqueadas.

## Ambiente e isolamento

PostgreSQL 17.12 Debian, PostgREST 13.0.4, pg_cron pacote 1.6.8 e extversion 1.6, pgcrypto 1.3, PL/pgSQL 1.0. Node 22.22.0 e npm 10.9.4 para a integração. Docker CLI/daemon local de uso regular e Supabase CLI não estavam disponíveis. A alternativa autorizada foi PostgreSQL e PostgREST reais no WSL2, com papéis/bootstrap mínimos declarados no script, sem simular respostas do banco. O laboratório não usou stack Supabase completo, Vault, GoTrue ou deployment hospedado.

- A coleta de artefatos foi separada e utilizou distribuição OCI oficial PostgreSQL no Docker Hub, PGDG para pg_cron e release GitHub do PostgREST. Digests e hashes estão em `work/h2-evidencias`. [PGDG](https://apt.postgresql.org/pub/repos/apt/pool/main/p/pg-cron/) · [PostgREST 13.0.4](https://github.com/PostgREST/postgrest/releases/tag/v13.0.4)
- O launcher criou namespaces próprios de mounts, PID e rede, chroot em tmpfs, checkout somente leitura, resolução local e nenhuma rota externa. Bancos `h2_clean_6006593` e `h2_legacy_6006593`, diretórios distintos em RAM, portas 55431/55432 em sockets Unix e nenhuma interface TCP do Postgres. A API de integração ficou em loopback por proxy fixo para o PostgREST; sem follow de redirects. A instalação das dependências do checkout usou cache offline.
- O preflight rejeitou oito configurações fictícias inválidas antes da conexão, verificou ausência de dotenv aplicável e nomes de variáveis herdadas incompatíveis. O SQL validou database, porta, data_directory, socket e marcador de identidade. O cliente HTTP só executou após recuperar o marcador sintético do cluster limpo via JWT gerado localmente. Segredos sintéticos ficaram em processo; o catálogo registra apenas se uma senha está definida.
- Os postgres, a API, o proxy e namespaces foram encerrados. Não houve container Docker, volume persistente, processo de produção ou cópia de dados reais. As quatro cópias antigas ficaram fora dos mounts e sem alterações. Scripts e evidências sem credenciais permanecem separados, em `work/h2-tools` e `work/h2-evidencias`.

## Reproduzir e acompanhar

- `launch.sh` executa a integração original e a auditoria; `launch-audit.sh` executa os cenários complementares; `launch-pizza.sh` reproduz a regressão de pizza (saída 1 é a falha observada). Os launchers devem ser invocados via `unshare -n -m -p --fork` no ambiente WSL usado pela auditoria, após preparar os artefatos com os digests registrados. `migrations.tsv` contém versão, resultado e tempo em ms por arquivo/cluster; as tentativas sem bootstrap estão em `vanilla-migrations.tsv` e `vanilla-migration-notices.txt`.
- Mudanças de infraestrutura do executor foram corrigidas entre tentativas: PATH de runuser, preflight pós-API e casts dos relatórios SQL. Nenhuma migration original foi alterada. O relatório final de catálogo e os testes são da execução recuperada.
- Prioridade: tornar o bloqueio e a reserva/troca mutuamente exclusivos no banco, com regressão concorrente; corrigir a montagem da fixture PostgREST com status explícito; definir exclusão de pizza sem sessão e reconfirmar capacidade/retensão; reproduzir permissões no stack Supabase completo e validar Server Actions. Consulte [migrations](H2_MIGRATIONS.md), [segurança](H2_SEGURANCA.md), [concorrência](H2_CONCORRENCIA.md), [retenção](H2_RETENCAO.md) e [experiências](H2_EXPERIENCIAS.md).
