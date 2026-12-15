# Instruções para desenvolvimento

## Começo de cada sessão

1. Leia [IA_ESTADO.md](IA_ESTADO.md) e o [roadmap de homologação](docs/homologacao/ROADMAP.md). Confira a etapa autorizada com o responsável.
2. Confira o diretório, branch, HEAD, estado local, worktrees e SHA remoto. Preserve alterações e staging existentes. Trabalhe sobre uma base identificada e registre o SHA de cada execução.
3. Consulte [ia.navegation.md](ia.navegation.md) para orientar a leitura e [productlog.md](productlog.md) para recuperar decisões. Confira código, migrations e testes atuais. Ao identificar divergência de produto, leve-a ao responsável antes de alterar regra.
4. Use o productlog para decisões de produto e razões de mudanças. Use IA_ESTADO para estado, evidências, autorizações e retomada. Mantenha referências cruzadas.

## Regra de trabalho

- Preserve histórico e comportamento dos fluxos existentes. Use mudanças pequenas e reversíveis, com regressão específica para cada correção.
- Mudanças de autenticação verificam acesso de recepção, isolamento de estadia, expiração, falha fechada e ausência de dados pessoais em respostas indevidas. Service role fica no servidor.
- Alterações de data respeitam `America/Sao_Paulo`, check-out e a fronteira da meia-noite. Preserve a separação por instalação, o limite por apartamento e a liberação após cancelamento.
- Alterações de reservas consideram concorrência, idempotência, histórico e acesso direto pelas actions. Mantenha os nomes de índices que o código interpreta. Valide interfaces de recepção e hóspede quando ambas compartilham a regra.
- Em experiências, valide edição simultânea por revisão e integridade ao mover ou excluir a sessão. Mudanças de capacidade, excesso, retenção ou visibilidade exigem decisão do hotel.
- Preserve migrations já publicadas e controle a compatibilidade de código e schema. Qualquer alteração de ambiente hospedado, deploy, merge, push ou commit segue autorização explícita da etapa.
- Nunca registre senhas, chaves, tokens ou dados reais de hóspedes. Execute testes com dados sintéticos e configuração isolada. Confirme o destino do navegador e do banco antes de uma ação de escrita, verifique operação sem saída para produção e preserve evidências redigidas.
- Só feche uma etapa com resultado ligado ao SHA, comandos, ambiente, testes executados ou omitidos, riscos restantes e próximo checkpoint.
