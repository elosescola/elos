-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 009: Unique constraint em anos_letivos(escola_id, ano)
-- ═══════════════════════════════════════════════════════════════════════════

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'anos_letivos'
      AND constraint_name = 'anos_letivos_escola_ano_unique'
  ) THEN
    ALTER TABLE anos_letivos
      ADD CONSTRAINT anos_letivos_escola_ano_unique UNIQUE (escola_id, ano);
  END IF;
END $$;
