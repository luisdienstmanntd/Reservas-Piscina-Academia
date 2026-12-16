# H1 — Baseline reproduzível

SHA obrigatório confirmado em HEAD destacado: `600659358b5e0ee7de208ffdaa651fe95dbf4e95`. Checkout `work/h0-referencia`. Estado inicial com quatro documentos H0 não rastreados, índice e arquivos rastreados sem diferenças. Os quatro checkouts preexistentes ficaram fora da execução e dos mounts. Sem commit, publicação, consulta hospedada, teste com gravação, migration ou reserva.

## Ambiente e preparação

- Baseline Linux amd64/WSL2, Node **22.22.0**, npm **10.9.4**, `CI=true`. Imagem oficial Node Bookworm Slim, manifesto linux/amd64 `sha256:7cc56ef285a8568121537d17b05e72128f01b89c54607b51acf084a50ef483f3`. As camadas foram verificadas pelo digest.
- O host apresentava Node 24.12.0, npm 11.6.2 e a variável técnica `CODEX_MCP_NODE_PATH` entre os nomes filtrados. O ambiente de execução foi recriado com `env -i`, sem herdar essa variável ou credenciais. Apenas `.env.template` existia no checkout. O controle rejeita arquivos dotenv relevantes para dev, teste e produção. Nenhum arquivo .env foi copiado.
- O lockfile v3 fixa versões, com **341 entradas sem URL/integridade declarada**. Para essas entradas, prepararam-se metadados do npm para a versão já fixada e verificaram-se 335 payloads distintos pela integridade do registro. Para 262 URLs declaradas, usou-se a integridade do lockfile. A preparação baixou apenas artefatos públicos de toolchain/registro e não executou dependências. O lockfile ficou intacto. Instalação offline dentro do namespace.
- Scripts auditados: `test` e `test:unit` chamam `vitest run`; integração usa configuração dedicada e Playwright pode iniciar/reaproveitar servidor. As ações da CI foram lidas via metadados. Pacotes marcados com lifecycle: esbuild, unrs-resolver e fsevents em dois caminhos; fsevents é opcional de macOS. Lifecycle da instalação ficou dentro da mesma contenção. [Isolamento dos testes](H1_ISOLAMENTO.md)
- Infraestrutura: sandbox Windows não iniciou o processo de inspeção, sendo usado o mecanismo de execução aprovado para leitura e preparação. A execução do projeto teve rede isolada no sistema operacional. Antes da tentativa final, houve um erro de configuração npm duplicada antes de executar instalação, uma falha de montagem temporária antes de executar npm e três `ENOTCACHED` de instalação (122 s, 6 s e 8 s), corrigidos preparando metadados faltantes com o cabeçalho solicitado pelo npm e preservando as versões do lock. Logs separados no diretório de evidências.

## Resultados no código original

- `npm ci` — saída **0**, 13 s, 494 pacotes. Sem atualização de dependências no repositório.
- `npx --no-install tsc --noEmit` — saída **0**, 7 s. Equivalente ao TypeScript da CI, com proteção explícita contra instalação pelo npx.
- `npm run lint` — saída **0**, 3 s.
- `npm run test:unit` — saída **0**, 25 s (Vitest reportou 24,67 s). **37/37 arquivos; 264 aprovados, zero reprovados, zero ignorados.** Nomes e contagens por arquivo no log Vitest e na lista `unit-executed.txt`. Vitest 3.2.7. Uma tentativa anterior parou antes da execução dos testes porque o chroot não resolvia localhost. O executor recebeu apenas entradas loopback em /etc/hosts e resolução por arquivo. O stderr inclui dois erros de banco simulados e um TypeError do mock de estadia, que não implementa update para a gravação de contato. O teste de stay_id passou, mas não demonstra que essa gravação funcionou. Nenhum teste ou código do repositório foi alterado para obter o resultado final.
- `npm run build` — saída **1**, 8 s. **Bloqueado em ambiente isolado**. Next.js 15.5.29 avisou da ausência de cache de build e reportou `ENOTFOUND` para `fonts.googleapis.com` ao compilar Inter e Playfair Display em `src/app/layout.tsx:2`. O executor não encaminhou resolução externa. O build completo não foi comprovado. Próxima opção segura: validar ativos licenciados e conteúdo fixado para empacotamento local, se uma mudança posterior for autorizada, mantendo o build sem saída externa.
- A [CI histórica 44111551074](https://github.com/REPOSITORY_OWNER/Reservas-Piscina-Academia/actions/runs/44111551074) registra sucesso em instalação, TypeScript, ESLint e testes no mesmo SHA. Os scripts `test` e `test:unit` executam `vitest run`. O endpoint de logs históricos detalhados retornou 403 na consulta; os totais históricos não foram inferidos. O workflow histórico não executa build, integração ou Playwright.

## Resultados das proteções de auditoria

- `node --test /runner/guard.test.mjs` — saída **0**, **20 aprovados**, zero reprovados/ignorados, 72 ms reportados no TAP da última execução. Inclui rejeições antes de qualquer conexão. Rede do processo restrita a loopback, sem resolução DNS externa, com ambiente sintético. Nenhuma suíte de integração ou Playwright foi executada e nenhum serviço de banco/Next foi iniciado.
- **Parecer H1: APROVADA para baseline e isolamento temporário da auditoria.** O build bloqueado está explicitamente registrado, conforme o critério de aceite. A proteção é local ao executor e não é certificação do Playwright ou do ambiente de homologação. As condições da H2 constam do roadmap e requerem autorização.

## Credencial literal

Em `tests/e2e/guest-booking-flow.spec.ts:27`, a senha alimenta o campo de login da recepção no E2E que emite link e grava reserva. O cabeçalho do arquivo trata o valor como senha fixa desse fluxo e avisa da possibilidade de gravação real, sem evidência de que seja somente uma fixture. No caminho histórico conhecido, o valor aparece pela primeira vez em `5f04e573ac82f96eea64ea9c07fb0201e19c3ef1` (16/04/2026). Busca exata sem exibir o valor em 262 commits acessíveis a partir das refs locais/remotas da cópia revelou apenas esse caminho em 222 combinações commit/caminho. Isso comprova exposição pública do literal, cuja validade permanece indeterminada. Classificação: **potencial credencial real exposta**. O proprietário deve determinar uso, rotação e eventual impacto. Em etapa autorizada, substituir o literal por variável exclusiva de teste, com falha fechada quando ausente. Nenhum uso do valor, tentativa de autenticação, alteração de senha ou reescrita do histórico ocorreu.

## Evidências e continuidade

Logs de comandos, saída Vitest com arquivos, preflight, rede, lista inventariada e recuperação de cache estão em `work/h1-evidencias`. Os scripts temporários e cache públicos estão em `work/h1-toolchain`. O diretório de evidências não contém o literal de senha pesquisado, valores reais ou dados de hóspedes. Consulte [registro de riscos](REGISTRO_RISCOS.md) e [plano H2](ROADMAP.md#plano-de-execução-da-h2-para-aprovação).
