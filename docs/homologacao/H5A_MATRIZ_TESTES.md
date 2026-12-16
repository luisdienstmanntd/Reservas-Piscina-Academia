# H5.A — Matriz de cenários

Base `6006593`. **APROVADO**: controle observado no escopo da evidência; **REPROVADO**: defeito/resultado contrário ao objetivo técnico; **PARCIAL**: implementação ou evidência incompleta/decisão pendente; **BLOQUEADO**: depende de requisito/acesso não autorizado; **NÃO VERIFICADO**: sem evidência suficiente. Resultados locais não comprovam comportamento hospedado. Severidade alta/média é triagem; “—” sem falha confirmada. Fontes e correções detalhadas nos demais relatórios.

| ID | Experiência / funcionalidade | Esperado ou ponto de decisão | Observado e evidência | Tipo / resultado | Severidade; proposta; decisão |
|---|---|---|---|---|---|
| C01 | Cinema: criar sessão | Um título/hora válidos por dia | PK e upsert com ignoreDuplicates; componente coberto | Estático + mock / APROVADO parcial | —; validar concorrência real de criação |
| C02 | Cinema: data/hora | Valores válidos, edição segura | Regex de hora, comparação de valores prévios; teste mockado | Mock / PARCIAL | Média; testar ABA e alteração concorrente |
| C03 | Cinema: inscrições | Hóspede, apartamento e nome válidos | 5 linhas; validação em action e checks de banco | Estático + mock / PARCIAL | Média; definir capacidade por pessoa |
| C04 | Cinema: duplicidade de pessoa | Não presumir regra | PK limita linha, não apartamento/pessoa | Estático / PARCIAL | Média; hotel decide duplicidade |
| C05 | Cinema: cancelamento | Estado/histórico conforme política | Ação disponível exclui fisicamente linha, sem status próprio identificado | Estático / PARCIAL | Alta; decidir cancelamento e retenção |
| C06 | Cinema: apagar sessão com participantes | Conhecer consequência e preservar segundo regra | RPC remove inscrição e sessão; H5A-H01 | PG isolado / PARCIAL: exclusão física comprovada, política de preservação pendente | Alta; confirmação/histórico dependem de decisão |
| C07 | Cinema: data com participantes | Mover e manter vínculo | RPC move dia e revisões com locks; sem FK; concorrência real não ensaiada | Estático / PARCIAL | Média; teste com duas conexões e falhas |
| C08 | Cinema: exibição/erros | Interface apresente valores e mensagem | Testes de componente mockam servidor; erro de carregamento coberto | Mock / PARCIAL | —; navegador/API reais pendentes |
| V01 | Vinho: capacidade diária | Definir se limite é obrigatório | Padrão 12; configurável 1–999; 3 pax aceitos com capacidade 1 | PG isolado / PARCIAL | Alta potencial; decisão A/B/C |
| V02 | Vinho: inscrições simultâneas | Aplicar regra decidida em concorrência | Duas conexões lançadas concorrentemente, linhas diferentes, ambas aceitas com capacidade 1; sem barreira no banco, sobreposição efetiva não comprovada | PG isolado / PARCIAL | Alta potencial; aplicar regra atômica conforme decisão |
| V03 | Vinho: erro de leitura da capacidade | Não representar falha como valor confirmado | Erro 500 simulado retorna sucesso e capacidade 12 | Mock / REPROVADO | Alta; diferenciar indisponibilidade de ausência |
| V04 | Vinho: aviso e exceção | Operador compreenda o excesso | Alerta só quando total anterior >= capacidade; sem motivo, sem validação prospectiva | Estático + componente mock / PARCIAL | Alta potencial; decidir A/B/C |
| V05 | Vinho: hóspedes e externos | Campos corretos e mínimo necessário | Apartamento obrigatório para hóspede; externo aceita contato; testes mockados | Estático + mock / PARCIAL | Média; decidir necessidade/retenção do contato |
| V06 | Vinho: quantidade e edição | Inteiro positivo e conflitos detectados | Pax 1–999 e revisão por linha; capacidade não validada em atualização | Estático + mock / PARCIAL | Alta potencial; definir limite em edição |
| V07 | Vinho: reduzir capacidade | Não presumir política | Upsert aceita número sem consultar ocupação | Estático / PARCIAL | Média; definir redução e exceções |
| V08 | Vinho: capacidade + detalhes | Evitar informação enganosa em falha | Duas ações separadas; UI informa capacidade salva se edição falhar | Estático / PARCIAL | Média; testar falha e decidir atomicidade |
| V09 | Vinho: cancelamento/exclusão/histórico | Preservar conforme decisão | DELETE de linha e DELETE em lote; sem status de cancelamento próprio identificado | Estático / PARCIAL | Alta; definir retenção e trilha |
| P01 | Pizza: inscrição sem sessão + excluir dia | Exclusão não deve afirmar sucesso deixando dados | RPC retorna falso e inscrição permanece | PG isolado / REPROVADO | Alta; definir contrato do dia e corrigir em fatia aprovada |
| P02 | Pizza: criar/editar sessão e horário | Data/hora válidas | Schema de ações valida horário; testes com mocks parciais | Estático + mock / PARCIAL | Média; validar UI e concorrência real |
| P03 | Pizza: quantidade | Ao menos uma pessoa, capacidade decidida | Inteiros >=0 e soma >0; ausência de enforcement agregado no código | Estático / PARCIAL | Alta potencial; hotel decide política |
| P04 | Pizza: contato, valor, cortesia | Validar e minimizar dados | Telefone normalizado, valor limitado, nota e preço; mock cobre casos | Mock / PARCIAL | Média; privacidade e valores dependem do hotel |
| P05 | Pizza: edição/exclusão de inscrição | Não sobrescrever edição antiga | UUID de revisão em UPDATE/DELETE; zero linhas é conflito | Estático + mock / PARCIAL | Média; testar múltiplos clientes e incerteza de resposta |
| P06 | Pizza: excluir dia e histórico | Decidir tratamento de dados e capacidade | Quando sessão existe RPC apaga inscrições; dia sem sessão reproduz P01 | PG isolado / REPROVADO | Alta; política explícita para dados e histórico |
| P07 | Pizza: ausência de sessão | Definir associação consistente | Ação aceita inscrição sem sessão; schema sem FK | Estático + PG isolado / PARCIAL | Alta; definir invariantes |
| G01 | Todas: sessão ausente | Nenhuma ação privilegiada | 12 ações recusaram antes do cliente admin | Mock / APROVADO no escopo | —; testar chamadas HTTP reais |
| G02 | Todas: sessão expirada/adulterada | Recusar sessão inválida | Verificador HMAC/expiração; 7 testes de sessão existentes | Unitário / APROVADO no escopo | —; integração cookie HTTP não feita |
| G03 | Todas: privilégios e RLS | Menor privilégio | H5A-S01: SELECT bookings negado anon/authenticated e EXECUTE delete negado anon; demais combinações não ensaiadas | PG isolado / PARCIAL | Alta potencial; matriz RLS real em ambiente de teste autorizado |
| G04 | Todas: service role/identidade | Autorizar cada ação e identificar operador | Guarda de sessão antes de cliente privilegiado; cookie genérico sem identidade individual demonstrada | Estático + mock / PARCIAL | Alta potencial; separar perfis e revisão de segurança |
| G05 | Todas: manipular IDs / chamada direta | Não confiar só na UI | Schemas no servidor validam chave e dados; ações mockadas sem sessão recusam | Estático + mock / PARCIAL | Alta potencial; HTTP real não verificado |
| G06 | Todas: conflito mesma linha | Evitar duas gravações na mesma linha | Duas chamadas lançadas concorrentemente, uma aceita e uma recusada pela PK H5A-C01; sem barreira para provar sobreposição | PG isolado / APROVADO no escopo | —; não prova capacidade agregada |
| G07 | Todas: alteração simultânea de sessão/capacidade | Evitar sobrescrita inesperada | Cinema compara valores anteriores; vinho/pizza detalhes/capacidade sem versão | Estático / PARCIAL | Média; testes de concorrência adicionais |
| G08 | Todas: nomes, contatos e observações | Minimizar acesso e evitar exposição | Dados nas tabelas e respostas autorizadas; não examinado tráfego HTTP real ou estado hospedado | Estático / NÃO VERIFICADO | Alta potencial; matriz de acesso e retenção |
| G09 | Todas: integridade e histórico | Evitar órfãos e perda indevida | Sem FK direta sessão/inscrição; exclusão física e P01 confirmados | Estático + PG / REPROVADO para histórico e P01 | Alta; política de cancelamento/recuperação |
| G10 | Todas: concorrência e falha de rede | Mensagens sem repetição insegura | Fluxos individuais não testados em rede real | Não executado / NÃO VERIFICADO | Média; teste de timeout pós-commit |
| G11 | Todas: E2E e hospedagem | Homologação sem dados reais | Não autorizado E2E legado sem isolamento integral; nenhum acesso hospedado | Não executado / BLOQUEADO | Alta; ambiente sintético aprovado antes de homologar |

## Execuções e limites

- `src/app/actions/experiences.test.ts` + `src/app/recepcao/experience-sheet.test.tsx`: **24/24** aprovados, mocks, Node com `Socket.connect`/`fetch` bloqueados, testes mockados e variáveis de banco vazias; não é sandbox de rede geral.
- `src/app/actions/experiences.h5a.test.ts`: **14/14** aprovados, mocks e mesma barreira Node, não sandbox geral; os testes documentam comportamento atual, não corrigem defeitos.
- `src/lib/reception-session.test.ts` + `src/lib/login-rate-limit.test.ts`: **11/11** aprovados; unidade, sem requisições reais.
- PostgreSQL 16 descartável, imagem já presente, rede none, sem portas/mounts; nove migrations existentes de experiências aplicadas somente nesse banco. `h5a-experiencias-regressao.sql`: quatro observações com rollback; `h5a-concorrencia.py`: dois ensaios, duas conexões lançadas concorrentemente sem barreira no banco; sobreposição efetiva não comprovada. Não é Supabase completo, nem mesma versão hospedada confirmada; contêiner removido.
- Nenhum teste completo de RLS por API, E2E, produção ou carga; não conferir a baseline de 291 testes da recepção com essa base anterior.
