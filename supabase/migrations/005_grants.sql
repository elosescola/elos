-- Permissões base para roles do Supabase.
-- RLS controla O QUE cada usuário vê; GRANT controla SE o role pode acessar a tabela.
-- Sem GRANT, o Postgres retorna "permission denied" antes de avaliar qualquer política RLS.

-- authenticated: usuários logados via anon key + JWT
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES  IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT                  ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Cobre tabelas criadas no futuro sem precisar re-rodar este arquivo
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES    TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT                  ON SEQUENCES TO authenticated;

-- service_role: admin client do servidor (bypasses RLS mas ainda precisa de GRANT)
GRANT ALL ON ALL TABLES    IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON TABLES    TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON SEQUENCES TO service_role;

-- anon: chamadas sem autenticação (ex: /convite/[token] busca convite pelo token)
GRANT SELECT ON convites TO anon;
GRANT SELECT ON escolas  TO anon;
