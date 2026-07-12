-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 028: corrige trigger de disciplinas ao aceitar convite
--
-- A migration 017 trocou o unique de professor_disciplinas de
-- (professor_id, disciplina_id) para (professor_id, disciplina_id, segmento),
-- mas não atualizou o trigger da migration 011, que ainda usa
-- ON CONFLICT (professor_id, disciplina_id) — alvo que deixou de existir.
-- Isso faz o INSERT do trigger falhar com erro de Postgres sempre que um
-- convite de professor com disciplinas_ids é aceito, o que aborta a própria
-- UPDATE de convites.status e impede as disciplinas de aparecerem no cadastro.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION fn_disciplinas_ao_aceitar_convite()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  prof_id UUID;
BEGIN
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
      INSERT INTO professor_disciplinas (escola_id, professor_id, disciplina_id, segmento)
        SELECT NEW.escola_id, prof_id, unnest(NEW.disciplinas_ids), ''
        ON CONFLICT (professor_id, disciplina_id, segmento) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
