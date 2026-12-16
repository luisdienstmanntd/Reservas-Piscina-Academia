# Reconciliação — pendente

Base 600659358b5e0ee7de208ffdaa651fe95dbf4e95, branch homologacao/h5-experiencias-coletivas. Nova migration local 20261214183804_h5b_experience_history_capacity.sql; 30 migrations versionadas originais sem alterações. Ações e componente da recepção, tipos e testes são compartilhados com a linha H2.1–H3.1, indisponível. Recuperar a linha original, comparar os diffs em ambiente isolado e integrar somente com autorização, verificando ordem e dependências das migrations e repetindo todos os gates. Não houve commit, merge nem deploy.

H5.B.1 altera os mesmos componentes e a migration candidata; necessário reconciliar respostas atrasadas e recepção H3.1 em checkout novo quando disponíveis. Não há autorização de merge.
