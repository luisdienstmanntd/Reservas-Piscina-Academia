# H5.A — Registro de riscos

Severidade é avaliação para triagem, não classificação oficial do hotel. Testes não usam produção.

| ID | Risco / evidência | Severidade | Situação e próximo passo |
|---|---|---|---|
| H5A-P01 | Pizza sem sessão: RPC retorna falso e mantém inscrição; reprodução SQL local. | Alta | Confirmar comportamento desejado; corrigir em fatia própria com transação e regressão, sem apagar dados reais. |
| H5A-H01 | Excluir sessão apaga inscrições fisicamente, inclusive sem distinção de dia passado; SQL local. | Alta | Definir histórico, reversibilidade e retenção antes de correção. |
| H5A-V01/V02 | Servidor/banco não impõe limite de vinho; total acima da capacidade, inclusive em chamadas lançadas concorrentemente, foi aceito localmente. | Alta se capacidade for limite rígido; decisão pendente | Definir A/B/C, alteração prospectiva, concorrência e exceções. Não rotular violação comercial antes da decisão. |
| H5A-V03 | Erro genérico ao ler capacidade do vinho retorna padrão 12 com sucesso; teste mockado. | Alta | Distinguir indisponibilidade de ausência esperada e informar usuário em fatia própria. |
| H5A-G01 | Ausência de histórico próprio detectada no código/migrations de experiências; retenção de dados pessoais dessas tabelas não demonstrada. | Alta potencial | Inventariar catálogo em ambiente autorizado e decidir retenção; não assumir apagamento automático ou perpetuidade. |
| H5A-G02 | Service role e sessão genérica de recepção; ausência de identidade individual/perfis nas ações. | Alta potencial | Ameaças, segregação por função e matriz real de permissões em atividade aprovada. Nenhuma exploração não autenticada comprovada. |
| H5A-G03 | Edição concorrente de capacidade e metadados sem versão; capacidade e edição são chamadas separadas. | Média | Testar duas sessões e falha intermediária; preservar resultado parcial. |
| H5A-C01 | Mesma linha concorrente: uma gravação aceita e uma recusada por PK no PostgreSQL descartável. | Controle parcial | Persistem conflitos entre linhas, pessoas duplicadas, ABA de título/hora e perda de respostas; não generalizar garantia. |

Faltam testes HTTP autenticados em ambiente descartável com RLS/PostgREST, banco hospedado e E2E; catálogo de produção pode divergir.


## H5.B — atualização parcial
Candidato local ainda não homologado: histórico de sessão transferida, reabertura de dia cancelado, privilégios efetivos e reconciliação com H3.1 necessitam decisão ou verificação. Ver H5B_RELATORIO_FINAL.md.

H5.B.1: risco de sobrelotação com snapshot antigo foi reproduzido e mitigado no candidato local; validação completa de concorrência/cutover permanece pendente. Quantidades legadas desconhecidas bloqueiam inscrições; regularização requer autorização própria.

Retomada H5.B.1: grants padrão excessivos de service_role encontrados na imagem Supabase foram revogados na candidata e testados localmente. Permissões/configuração efetivas hospedadas, Data API, recepção H3.1, backup integral e quantidades legadas reais permanecem fora da evidência local e dependem da consolidação e homologação previstas.
