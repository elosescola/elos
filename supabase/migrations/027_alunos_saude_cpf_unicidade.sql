-- Cadastro de alunos: unicidade de CPF, e registros estruturados de saúde
-- (alergias e medicamentos).

-- ── Normalizar CPFs existentes (somente dígitos) ────────────────────────────
-- Necessário para que a comparação de duplicidade funcione independente de
-- como o CPF foi digitado/formatado no passado.
UPDATE alunos
   SET cpf = regexp_replace(cpf, '\D', '', 'g')
 WHERE cpf IS NOT NULL;

UPDATE aluno_responsaveis
   SET cpf = regexp_replace(cpf, '\D', '', 'g')
 WHERE cpf IS NOT NULL;

-- ── Unicidade de CPF ─────────────────────────────────────────────────────────
-- Aluno: não permite dois alunos ATIVOS com o mesmo CPF na mesma escola.
-- Se esta migração falhar aqui, já existem duplicidades na base — é preciso
-- corrigir os cadastros conflitantes antes de reaplicar.
CREATE UNIQUE INDEX IF NOT EXISTS idx_alunos_cpf_ativo_unico
  ON alunos(escola_id, cpf)
  WHERE ativo = true AND cpf IS NOT NULL AND cpf <> '';

-- Responsável: não permite dois responsáveis com o mesmo CPF para o mesmo aluno.
CREATE UNIQUE INDEX IF NOT EXISTS idx_aluno_responsaveis_cpf_unico
  ON aluno_responsaveis(aluno_id, cpf)
  WHERE cpf IS NOT NULL AND cpf <> '';

-- ── Alergias (registro estruturado) ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS aluno_alergias (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id     UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  aluno_id      UUID NOT NULL REFERENCES alunos(id)  ON DELETE CASCADE,
  nome          TEXT NOT NULL,
  gravidade     TEXT,
  observacoes   TEXT,
  criado_em     TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_aluno_alergias_aluno  ON aluno_alergias(aluno_id);
CREATE INDEX IF NOT EXISTS idx_aluno_alergias_escola ON aluno_alergias(escola_id);
ALTER TABLE aluno_alergias ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "aluno_alergias_escola" ON aluno_alergias;
CREATE POLICY "aluno_alergias_escola" ON aluno_alergias FOR ALL USING (escola_id = minha_escola_id());
GRANT ALL ON TABLE aluno_alergias TO anon, authenticated, service_role;

-- Migra o texto livre existente em alunos.alergias para um registro estruturado,
-- e remove a coluna legada (nenhum outro código do app a referencia).
INSERT INTO aluno_alergias (escola_id, aluno_id, nome)
SELECT escola_id, id, trim(alergias)
  FROM alunos
 WHERE alergias IS NOT NULL AND trim(alergias) <> '';

ALTER TABLE alunos DROP COLUMN IF EXISTS alergias;

-- ── Medicamentos (uso contínuo ou por vigência) ─────────────────────────────
CREATE TABLE IF NOT EXISTS aluno_medicamentos (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id       UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  aluno_id        UUID NOT NULL REFERENCES alunos(id)  ON DELETE CASCADE,
  nome            TEXT NOT NULL,
  posologia       TEXT,
  horarios        TEXT[] NOT NULL DEFAULT '{}',
  uso_continuo    BOOLEAN NOT NULL DEFAULT false,
  vigencia_inicio DATE,
  vigencia_fim    DATE,
  observacoes     TEXT,
  anexos          JSONB NOT NULL DEFAULT '[]',
  criado_em       TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em   TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_aluno_medicamentos_aluno  ON aluno_medicamentos(aluno_id);
CREATE INDEX IF NOT EXISTS idx_aluno_medicamentos_escola ON aluno_medicamentos(escola_id);
ALTER TABLE aluno_medicamentos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "aluno_medicamentos_escola" ON aluno_medicamentos;
CREATE POLICY "aluno_medicamentos_escola" ON aluno_medicamentos FOR ALL USING (escola_id = minha_escola_id());
GRANT ALL ON TABLE aluno_medicamentos TO anon, authenticated, service_role;

DROP TRIGGER IF EXISTS trg_aluno_medicamentos_upd ON aluno_medicamentos;
CREATE TRIGGER trg_aluno_medicamentos_upd
  BEFORE UPDATE ON aluno_medicamentos
  FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();

-- ── Storage: anexos de medicamentos (receitas/laudos) ───────────────────────
-- Bucket privado — leitura via URL assinada (mesmo padrão de 'chat-anexos').
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'medicamentos-anexos', 'medicamentos-anexos', false, 10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "medicamentos_anexos_upload"  ON storage.objects;
DROP POLICY IF EXISTS "medicamentos_anexos_leitura" ON storage.objects;
DROP POLICY IF EXISTS "medicamentos_anexos_delete"  ON storage.objects;

CREATE POLICY "medicamentos_anexos_upload" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'medicamentos-anexos');
CREATE POLICY "medicamentos_anexos_leitura" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'medicamentos-anexos');
CREATE POLICY "medicamentos_anexos_delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'medicamentos-anexos');
