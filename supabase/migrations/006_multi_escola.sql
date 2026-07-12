-- 006_multi_escola.sql
-- Separa identidade de autenticação da identidade de escola.
-- Um mesmo usuário auth pode pertencer a múltiplas escolas
-- (ex: professor que leciona em dois colégios).
--
-- Para dados existentes: perfis.id = auth.uid() hoje, portanto auth_user_id = id.
-- Para dados novos: inserts devem fornecer auth_user_id explicitamente.

ALTER TABLE perfis ADD COLUMN IF NOT EXISTS auth_user_id UUID;
UPDATE perfis SET auth_user_id = id WHERE auth_user_id IS NULL;
ALTER TABLE perfis ALTER COLUMN auth_user_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_perfis_auth_user ON perfis(auth_user_id);

-- ── minha_escola_id() ─────────────────────────────────────────────────────────
-- Suporta troca de escola via header HTTP x-escola-id.
-- 1. Se o header está presente e o usuário realmente pertence àquela escola → usa ela.
-- 2. Caso contrário → primeira escola do usuário (ordem de criação).

CREATE OR REPLACE FUNCTION minha_escola_id()
RETURNS UUID AS $$
DECLARE
  v_escola_id UUID;
  v_raw       TEXT;
  v_requested TEXT;
BEGIN
  BEGIN
    v_raw := current_setting('request.headers', true);
    IF v_raw IS NOT NULL AND v_raw != '' THEN
      v_requested := (v_raw::jsonb)->>'x-escola-id';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_requested := NULL;
  END;

  IF v_requested IS NOT NULL AND v_requested != '' THEN
    SELECT escola_id INTO v_escola_id
    FROM perfis
    WHERE auth_user_id = auth.uid()
      AND escola_id    = v_requested::UUID;
    IF FOUND THEN RETURN v_escola_id; END IF;
  END IF;

  SELECT escola_id INTO v_escola_id
  FROM perfis
  WHERE auth_user_id = auth.uid()
  ORDER BY criado_em
  LIMIT 1;

  RETURN v_escola_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- ── meu_perfil() ──────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION meu_perfil()
RETURNS perfil_usuario AS $$
DECLARE
  v_perfil    perfil_usuario;
  v_raw       TEXT;
  v_requested TEXT;
BEGIN
  BEGIN
    v_raw := current_setting('request.headers', true);
    IF v_raw IS NOT NULL AND v_raw != '' THEN
      v_requested := (v_raw::jsonb)->>'x-escola-id';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_requested := NULL;
  END;

  IF v_requested IS NOT NULL AND v_requested != '' THEN
    SELECT perfil INTO v_perfil
    FROM perfis
    WHERE auth_user_id = auth.uid()
      AND escola_id    = v_requested::UUID;
    IF FOUND THEN RETURN v_perfil; END IF;
  END IF;

  SELECT perfil INTO v_perfil
  FROM perfis
  WHERE auth_user_id = auth.uid()
  ORDER BY criado_em
  LIMIT 1;

  RETURN v_perfil;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;
