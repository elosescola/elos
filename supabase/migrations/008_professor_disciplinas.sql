-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 008: Qualificações de professor por disciplina
--
-- Registra quais disciplinas um professor está habilitado a ensinar,
-- independente de vínculo com turma. vinculos_professor continua sendo
-- a alocação real (professor × turma × disciplina).
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS professor_disciplinas (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id     UUID NOT NULL REFERENCES escolas(id)     ON DELETE CASCADE,
  professor_id  UUID NOT NULL REFERENCES perfis(id)      ON DELETE CASCADE,
  disciplina_id UUID NOT NULL REFERENCES disciplinas(id) ON DELETE CASCADE,
  criado_em     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(professor_id, disciplina_id)
);

CREATE INDEX IF NOT EXISTS idx_prof_disc_professor ON professor_disciplinas(professor_id);
CREATE INDEX IF NOT EXISTS idx_prof_disc_escola    ON professor_disciplinas(escola_id);

ALTER TABLE professor_disciplinas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "professor_disciplinas_escola" ON professor_disciplinas
  FOR ALL USING (escola_id = minha_escola_id());

GRANT ALL ON TABLE professor_disciplinas TO anon, authenticated, service_role;
