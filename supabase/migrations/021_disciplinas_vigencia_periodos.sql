-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 021: disciplinas — período de vigência e tipo eletiva
--
-- 1. Novo tipo de disciplina "eletiva".
-- 2. Tipo default ao cadastrar passa a ser "complementar".
-- 3. Vigência automática: flag que indica que uma nova vigência deve ser
--    registrada automaticamente quando um novo ano letivo for iniciado
--    (tela de anos letivos ainda por vir).
-- 4. anos_vigentes (INT[]) dá lugar a periodos_vigencia (JSONB), permitindo
--    que a disciplina saia de vigência no meio do ano em vez de apenas por
--    ano completo. Array vazio = vigente sempre (mesma semântica legada).
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1 e 2. Categoria: eletiva + default complementar ──────────────────────────

ALTER TABLE disciplinas DROP CONSTRAINT IF EXISTS disciplinas_categoria_check;
ALTER TABLE disciplinas ADD CONSTRAINT disciplinas_categoria_check
  CHECK (categoria IN ('obrigatoria', 'complementar', 'extra', 'eletiva'));
ALTER TABLE disciplinas ALTER COLUMN categoria SET DEFAULT 'complementar';

ALTER TABLE turma_disciplinas DROP CONSTRAINT IF EXISTS turma_disciplinas_categoria_check;
ALTER TABLE turma_disciplinas ADD CONSTRAINT turma_disciplinas_categoria_check
  CHECK (categoria IN ('obrigatoria', 'complementar', 'extra', 'eletiva'));

-- ── 3. Vigência automática ao iniciar novo ano letivo ─────────────────────────

ALTER TABLE disciplinas
  ADD COLUMN IF NOT EXISTS vigencia_automatica BOOLEAN NOT NULL DEFAULT false;

-- ── 4. Período de vigência ─────────────────────────────────────────────────────
-- Cada item: { "inicio": "YYYY-MM-DD", "fim": "YYYY-MM-DD" | null }
-- fim = null significa período em vigor (sem data de término definida).

ALTER TABLE disciplinas
  ADD COLUMN IF NOT EXISTS periodos_vigencia JSONB NOT NULL DEFAULT '[]';

-- Backfill: cada ano solto em anos_vigentes vira um período de 1º/jan a 31/dez.
UPDATE disciplinas
   SET periodos_vigencia = (
     SELECT COALESCE(jsonb_agg(jsonb_build_object(
              'inicio', make_date(ano, 1, 1),
              'fim',    make_date(ano, 12, 31)
            ) ORDER BY ano), '[]'::jsonb)
       FROM unnest(anos_vigentes) AS ano
   )
 WHERE anos_vigentes IS NOT NULL AND array_length(anos_vigentes, 1) > 0;

ALTER TABLE disciplinas DROP COLUMN IF EXISTS anos_vigentes;
