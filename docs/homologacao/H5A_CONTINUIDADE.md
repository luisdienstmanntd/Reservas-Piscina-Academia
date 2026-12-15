# H5.A — Continuidade e integração futura

- Checkout independente: `homologacao/h5-experiencias-coletivas`, HEAD/base `600659358b5e0ee7de208ffdaa651fe95dbf4e95`. Criado no computador de casa para auditoria, sem reconstruir H2.1–H3.1. A branch da recepção e o candidato `76de4978717edb6bd083a0b4f0b353c2f825afdf` não estão disponíveis aqui; não afirmar que a H5.A reflete correções locais. Nenhum commit/push/PR/merge/deploy autorizado.
- Arquivos produzidos: oito documentos H5A em `docs/homologacao/`; `src/app/actions/experiences.h5a.test.ts`; `tests/auditoria/h5a-experiencias-regressao.sql`, `h5a-concorrencia.py` e `sem-rede.cjs`. Sem alterações de código funcional, migrations ou arquivo do checkout preexistente. Dependências instaladas com `npm ci --ignore-scripts` neste checkout; `node_modules` não é evidência versionada.
- Reconciliar somente após recuperar o checkout mais recente da recepção e inspecionar `git status`, diffs e backups, inclusive `vercel.json`. Comparar árvores e histórico com base comum; verificar sobreposição nas Server Actions, componentes, validadores, autenticação, migrations, testes, `productlog.md` e documentos. Este material é independente e não substitui os documentos da recepção. Obter aprovação antes de qualquer integração.
- Na versão consolidada, reaplicar somente evidências e testes compatíveis com regras aprovadas, preservando correções H2.1–H3.1. Revalidar migrações, testes unitários/integrados, concorrência e E2E em ambientes isolados; não transportar credenciais, bancos, Docker volumes, `node_modules` ou dados reais. Tratar conflitos sem sobrescrever trabalho; rever política de histórico e retenção. H5.B exige autorização específica.
- O contêiner sintético `h5a-audit-20261214` foi removido após os testes; rede `none`, nenhuma porta ou mount e tmpfs no diretório de dados. Scripts de regressão são reexecutáveis apenas após preparar banco descartável equivalente, nunca contra hospedado; Python exige o nome e valida isolamento. O teste SQL é enviado apenas ao contêiner local por `docker exec`.

## Proposta para H5.B — somente após autorização

1. Após revisão independente da H5.A, obter decisão sobre excesso de capacidade, histórico e exclusão de pizza sem sessão.
2. Delimitar correção pequena do defeito P01 e do tratamento de erro de capacidade V03, com testes de regressão e sem modificar outras experiências sem necessidade demonstrada.
3. Projetar separadamente política de capacidade concorrente e histórico/retenção conforme decisões do hotel, com testes de duas conexões sincronizadas e validação de autorização.
4. Antes de implementar na base compartilhada, recuperar e reconciliar o trabalho da recepção; executar novamente testes em checkout consolidado e ambiente isolado. Não fazer merge nem deploy sem autorização própria.

## H5.B em andamento

O proprietário autorizou a H5.B local e aprovou D01–D07; ver `H5B_DECISOES_APROVADAS.md` e checkpoint `H5B_RELATORIO_FINAL.md`. A reconciliação com a recepção continua pendente; não há autorização de commit ou publicação.


H5.B.1 iniciada: ver H5B1_ESTADO_INICIAL.md e H5B1_RELATORIO_FINAL.md. A capacidade de cinema por linhas ainda não satisfaz D09; trabalho parcial, não publicar.

H5.B.1: ver checkpoint posterior em H5B1_RELATORIO_FINAL.md; execução funcional local parcial, segurança e reconciliação ainda pendentes.
