# Regressão da concorrência de reservas

`reservation-slot-interlock.test.mjs` é acionado intencionalmente fora da seleção padrão do Vitest. C04 (criação) e C05 (troca) exercitam os dois ordenamentos, com conexões PostgreSQL independentes e DML sob `SET ROLE service_role`. Uma terceira conexão confirma `pg_blocking_pids`. O teste verifica o estado final do banco, inclusive o slot de origem em C05, e o SQLSTATE do concorrente derrotado.

## Execução local e futura CI

1. Prepare PostgreSQL em um **namespace Linux exclusivo com loopback**, sem segredos herdados nem volumes preexistentes. Use um cluster novo em `/run/reservation-interlock-test/data`, socket em `/run/reservation-interlock-test/socket`, porta 55431 e `listen_addresses = ''`. A conexão é local ao socket, com o papel inicial `postgres`; reserve esse cluster à auditoria.
2. Crie a base `reservation_interlock_test`, configure `reservation_interlock.disposable = 'yes'` no cluster descartável e aplique o bootstrap e as migrations através do executor local aprovado. O runner abre as conexões somente após verificação de SO, namespace, ausência de variáveis herdadas, socket e identidade do banco. Prepare `psql` no PATH com a mesma versão principal do servidor.
3. No mesmo namespace, execute `RESERVATION_INTERLOCK_TEST=1 node --test tests/regression/reservation-slot-interlock.test.mjs`. Há uma disputa por cenário e por direção. Use um cluster por execução, sem outros jobs concorrentes, e destrua a instância ao finalizar. As fixtures são sintéticas e a limpeza por UUID é feita após fechar as sessões.
4. Para CI futura, encapsule os mesmos pré-requisitos num job separado, com dependências verificadas antes de desabilitar egress e evidências de execução coletadas sem dados pessoais. A suite SQL complementa os testes de PostgREST através do Supabase local; a validação dos papéis e rotas da API continua no gate de stack completo. Nenhum workflow foi alterado nesta etapa.

## Cutover e evidências

A suíte acima valida C04 e C05 após a instalação. A [nota técnica](../../docs/homologacao/RESERVATION_SLOT_INTERLOCK.md) descreve a matriz de cutover, a pré-carga, as evidências locais e o futuro gate do Supabase completo.
