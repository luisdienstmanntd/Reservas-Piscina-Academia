# Cinema — pessoas e legados

D09: campo pax obrigatório na interface e Server Action; trigger calcula soma de inscritos ativos por dia e rejeita excesso. Constraint anterior exigia pax nulo; o novo candidato conserva nulos legados, sem inventar valores. Quando há registro ativo de quantidade desconhecida, novas inscrições são bloqueadas até regularização autorizada. Ensaio de migração legada sintética preservou nulo e bloqueou inclusão. SQL RED anterior e GREEN em h5b1-cinema-pessoas*.sql; seis testes da action.

O valor operacional de registros reais requer levantamento e regularização especificamente autorizados antes de publicação. Não consultar produção nesta atividade.

## Regularização na homologação prevista

Antes de qualquer publicação, obter autorização específica para avaliar os dados reais, preparar backup verificável e ensaiar restauração. Uma pessoa autorizada deve identificar inscrições ativas sem pax, confirmar a quantidade por fonte operacional confiável e registrar a decisão e a evidência sem divulgar dados pessoais. Somente uma alteração autorizada e auditável poderá preencher valores confirmados; registros sem quantidade comprovada continuam bloqueando novas inscrições. Revalidar a soma de pessoas, a capacidade e os fluxos após a correção. Nenhuma consulta ou regularização real foi feita nesta atividade.
