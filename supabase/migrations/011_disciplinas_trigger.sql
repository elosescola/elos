-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 011: trigger de disciplinas ao aceitar convite de professor
--
-- Quando convites.status muda para 'aceito' (em finalizarCadastro), o perfil
-- já existe. O trigger lê disciplinas_ids do convite e cria os registros em
-- professor_disciplinas automaticamente — sem que a camada de auth precise
-- conhecer tabelas de domínio pedagógico.
-- ═══════════════════════════════════════════════════════════════════════════

-- Garante que as colunas da migration 010 existam (idempotente)
ALTER TABLE convites
  ADD COLUMN IF NOT EXISTS enviado         BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS disciplinas_ids UUID[]  NOT NULL DEFAULT '{}';

-- ── Função do trigger ────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION fn_disciplinas_ao_aceitar_convite()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  prof_id UUID;
BEGIN
  -- Somente quando o convite de professor é aceito pela primeira vez
  IF NEW.status = 'aceito'
     AND (OLD.status IS DISTINCT FROM 'aceito')
     AND NEW.perfil = 'professor'
     AND cardinality(NEW.disciplinas_ids) > 0
  THEN
    SELECT id INTO prof_id
      FROM perfis
     WHERE email     = NEW.email
       AND escola_id = NEW.escola_id
     LIMIT 1;

    IF prof_id IS NOT NULL THEN
      INSERT INTO professor_disciplinas (escola_id, professor_id, disciplina_id)
        SELECT NEW.escola_id, prof_id, unnest(NEW.disciplinas_ids)
        ON CONFLICT (professor_id, disciplina_id) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ── Trigger ──────────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS tg_disciplinas_ao_aceitar_convite ON convites;

CREATE TRIGGER tg_disciplinas_ao_aceitar_convite
  AFTER UPDATE OF status ON convites
  FOR EACH ROW
  EXECUTE FUNCTION fn_disciplinas_ao_aceitar_convite();
