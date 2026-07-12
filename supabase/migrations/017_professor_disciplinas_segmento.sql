-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 016: Segmento de atuação por disciplina do professor
--
-- Adiciona o campo segmento à tabela professor_disciplinas para que cada
-- vínculo professor × disciplina seja qualificado pelo segmento escolar
-- (ex.: "Fundamental I", "Ensino Médio"). Registros anteriores recebem
-- segmento = '' (sem segmento definido) e continuam válidos.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE professor_disciplinas
  ADD COLUMN IF NOT EXISTS segmento TEXT NOT NULL DEFAULT '';

-- Substitui o unique anterior (professor_id, disciplina_id) pelo triplo
-- (professor_id, disciplina_id, segmento), permitindo que o mesmo professor
-- lecione a mesma disciplina em segmentos distintos.
ALTER TABLE professor_disciplinas
  DROP CONSTRAINT IF EXISTS professor_disciplinas_professor_id_disciplina_id_key;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'professor_disciplinas_professor_id_disciplina_id_segmento_key'
      AND conrelid = 'professor_disciplinas'::regclass
  ) THEN
    ALTER TABLE professor_disciplinas
      ADD CONSTRAINT professor_disciplinas_professor_id_disciplina_id_segmento_key
      UNIQUE (professor_id, disciplina_id, segmento);
  END IF;
END $$;
