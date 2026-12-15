# Permissões — evidência limitada

Em PostgreSQL descartável e roles sintéticos, testou-se service_role com BYPASSRLS: INSERT operacional permitido; UPDATE direto de dia/cancelamento, DELETE e alteração de eventos rejeitados. Anon e authenticated sem EXECUTE da RPC de cancelamento nos testes existentes. Esses ensaios não equivalem à análise completa de RLS, autenticação, Data API ou Supabase hospedado. Auditoria especializada e matriz completa continuam pendentes; não homologar segurança.

## Verificação complementar em Supabase PostgreSQL descartável

A imagem tinha grants padrão adicionais a service_role. RED: TRUNCATE de reservas, sessões e marcador e DELETE do marcador estavam disponíveis. A migration candidata foi corrigida para revogar privilégios excessivos e EXECUTE de funções internas, preservando apenas os necessários. GREEN: tentativas sob service_role de TRUNCATE, DELETE/INSERT no marcador e alteração dos eventos recusadas; SELECT operacional e RPC autorizada passaram. Anon e authenticated não puderam consultar tabelas protegidas nem chamar RPCs administrativas no teste local. RLS estava habilitado nas cinco tabelas. service_role possui BYPASSRLS; a autorização depende também das Server Actions. Não é evidência da Data API, configuração hospedada ou identidade individual.
