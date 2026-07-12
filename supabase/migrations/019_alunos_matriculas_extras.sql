-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 019: Campos extras em alunos e matrículas
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Alunos: campo alergias ─────────────────────────────────────────────────

ALTER TABLE alunos
  ADD COLUMN IF NOT EXISTS alergias TEXT;

-- ── 2. Matrículas: série, turno, horário, financeiro e status ─────────────────

ALTER TABLE matriculas
  ADD COLUMN IF NOT EXISTS serie               TEXT,
  ADD COLUMN IF NOT EXISTS turno               TEXT,
  ADD COLUMN IF NOT EXISTS horario             TEXT,
  ADD COLUMN IF NOT EXISTS desconto_pedagogico NUMERIC(5,2)  NOT NULL DEFAULT 0
    CHECK (desconto_pedagogico  >= 0 AND desconto_pedagogico  <= 100),
  ADD COLUMN IF NOT EXISTS valor_contaturno    NUMERIC(10,2) NOT NULL DEFAULT 0
    CHECK (valor_contaturno     >= 0),
  ADD COLUMN IF NOT EXISTS desconto_contaturno NUMERIC(5,2)  NOT NULL DEFAULT 0
    CHECK (desconto_contaturno  >= 0 AND desconto_contaturno  <= 100),
  ADD COLUMN IF NOT EXISTS observacao          TEXT,
  ADD COLUMN IF NOT EXISTS status              TEXT          NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'confirmado'));
