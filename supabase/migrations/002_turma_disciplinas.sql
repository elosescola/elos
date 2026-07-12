-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 002: Turma-disciplinas e histórico de professores
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Categoria nas disciplinas (obrigatória / complementar / extra) ─────────

ALTER TABLE disciplinas
  ADD COLUMN IF NOT EXISTS categoria TEXT NOT NULL DEFAULT 'obrigatoria'
    CHECK (categoria IN ('obrigatoria', 'complementar', 'extra'));

-- ── 2. Quais disciplinas existem em cada turma ────────────────────────────────
--
-- Cada turma pode ter um subconjunto das disciplinas da escola, com categoria
-- que pode diferir do default, e uma flag `ativa` que indica se a disciplina
-- se aplica (true) ou não (false) naquela turma específica.

CREATE TABLE IF NOT EXISTS turma_disciplinas (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id     UUID NOT NULL REFERENCES escolas(id)     ON DELETE CASCADE,
  turma_id      UUID NOT NULL REFERENCES turmas(id)      ON DELETE CASCADE,
  disciplina_id UUID NOT NULL REFERENCES disciplinas(id) ON DELETE CASCADE,
  -- Categoria pode ser diferente do default da disciplina (ex: Inglês pode ser
  -- obrigatória no Fundamental II mas complementar no Fundamental I)
  categoria     TEXT NOT NULL DEFAULT 'obrigatoria'
    CHECK (categoria IN ('obrigatoria', 'complementar', 'extra')),
  -- false = "esta disciplina não se aplica a esta turma"
  ativa         BOOLEAN NOT NULL DEFAULT true,
  criado_em     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(turma_id, disciplina_id)
);

CREATE INDEX IF NOT EXISTS idx_turma_disc_turma   ON turma_disciplinas(turma_id);
CREATE INDEX IF NOT EXISTS idx_turma_disc_escola  ON turma_disciplinas(escola_id);

ALTER TABLE turma_disciplinas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "turma_disciplinas_escola" ON turma_disciplinas
  FOR ALL USING (escola_id = minha_escola_id());

-- Grants para as roles do PostgREST (necessário quando a tabela é criada via SQL raw)
GRANT ALL ON TABLE turma_disciplinas TO anon, authenticated, service_role;

-- ── 3. Histórico de professores em vinculos_professor ─────────────────────────
--
-- Adicionamos `inicio` e `fim` para rastrear quando cada professor esteve
-- responsável por uma disciplina em uma turma.
-- `fim IS NULL` = professor ativo atualmente.
-- `fim IS NOT NULL` = registro histórico.

ALTER TABLE vinculos_professor
  ADD COLUMN IF NOT EXISTS inicio DATE DEFAULT CURRENT_DATE;

ALTER TABLE vinculos_professor
  ADD COLUMN IF NOT EXISTS fim DATE;

-- Remover antiga UNIQUE constraint que impede histórico.
-- Nome auto-gerado pelo PostgreSQL para UNIQUE(professor_id, turma_id, disciplina_id).
ALTER TABLE vinculos_professor
  DROP CONSTRAINT IF EXISTS vinculos_professor_professor_id_turma_id_disciplina_id_key;

-- Novo índice parcial: garante no máximo um professor ativo por turma+disciplina.
-- Registros históricos (fim IS NOT NULL) não participam da constraint.
CREATE UNIQUE INDEX IF NOT EXISTS idx_vinculos_prof_ativo
  ON vinculos_professor(turma_id, disciplina_id)
  WHERE fim IS NULL;
