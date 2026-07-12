-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 020: manutenções de cadastros
--
-- 1. Perfis: status de registro (registrado/convidado/habilitado/cancelado)
--    separado da situação (ativo/inativo) + datas de admissão/desligamento.
-- 2. Disciplinas: anos vigentes (multi-ano).
-- 3. Alunos: foto, observações, indicador de pais separados.
-- 4. Responsáveis (filiação): indicador de falecido.
-- 5. Matrículas: segmento, vigência, parcelas, rescisão.
-- 6. Storage: bucket público de avatares/fotos.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Perfis: status do registro + admissão/desligamento ────────────────────
-- status_registro:
--   'registrado' = cadastro criado, convite ainda não enviado
--   'convidado'  = convite enviado, aguardando aceite
--   'habilitado' = pessoa aceitou o convite e criou o login
--   'cancelado'  = desligado (data_desligamento preenchida)
-- A partir desta migration, perfis.ativo passa a significar apenas a SITUAÇÃO
-- (ativo/inativo) da pessoa na escola — independente do status do registro.

ALTER TABLE perfis
  ADD COLUMN IF NOT EXISTS status_registro   TEXT NOT NULL DEFAULT 'registrado',
  ADD COLUMN IF NOT EXISTS data_admissao     DATE,
  ADD COLUMN IF NOT EXISTS data_desligamento DATE;

ALTER TABLE perfis DROP CONSTRAINT IF EXISTS perfis_status_registro_valido;
ALTER TABLE perfis ADD CONSTRAINT perfis_status_registro_valido
  CHECK (status_registro IN ('registrado', 'convidado', 'habilitado', 'cancelado'));

-- Backfill: quem está ativo hoje aceitou o convite (ou é o diretor fundador)
UPDATE perfis SET status_registro = 'habilitado' WHERE ativo = true;

-- Perfis pré-criados com convite pendente: registrado ou convidado
UPDATE perfis p
   SET status_registro = CASE WHEN COALESCE(c.enviado, true) THEN 'convidado' ELSE 'registrado' END
  FROM convites c
 WHERE c.email = p.email
   AND c.escola_id = p.escola_id
   AND c.status = 'pendente'
   AND p.status_registro <> 'habilitado';

-- Situação agora é independente: perfis pré-criados aguardando convite
-- passam a "ativos" (a inatividade anterior significava apenas "não aceitou")
UPDATE perfis p
   SET ativo = true
  FROM convites c
 WHERE c.email = p.email
   AND c.escola_id = p.escola_id
   AND c.status = 'pendente'
   AND p.ativo = false;

-- ── 2. Disciplinas: anos vigentes ─────────────────────────────────────────────
-- Array vazio = vigente em todos os anos (comportamento legado).

ALTER TABLE disciplinas
  ADD COLUMN IF NOT EXISTS anos_vigentes INT[] NOT NULL DEFAULT '{}';

-- ── 3. Alunos: foto, observações, pais separados ─────────────────────────────

ALTER TABLE alunos
  ADD COLUMN IF NOT EXISTS foto_url       TEXT,
  ADD COLUMN IF NOT EXISTS observacoes    TEXT,
  ADD COLUMN IF NOT EXISTS pais_separados BOOLEAN NOT NULL DEFAULT false;

-- ── 4. Filiação: indicador de falecido ────────────────────────────────────────

ALTER TABLE aluno_responsaveis
  ADD COLUMN IF NOT EXISTS falecido BOOLEAN NOT NULL DEFAULT false;

-- ── 5. Matrículas: segmento, vigência, parcelas, rescisão ─────────────────────

ALTER TABLE matriculas
  ADD COLUMN IF NOT EXISTS segmento        TEXT,
  ADD COLUMN IF NOT EXISTS inicio_vigencia DATE,
  ADD COLUMN IF NOT EXISTS fim_vigencia    DATE,
  ADD COLUMN IF NOT EXISTS qtd_parcelas    INT NOT NULL DEFAULT 12,
  ADD COLUMN IF NOT EXISTS data_rescisao   DATE;

ALTER TABLE matriculas DROP CONSTRAINT IF EXISTS matriculas_qtd_parcelas_valida;
ALTER TABLE matriculas ADD CONSTRAINT matriculas_qtd_parcelas_valida
  CHECK (qtd_parcelas BETWEEN 1 AND 12);

-- Status ganha 'rescindido' (rescisão do contrato → aluno inativo)
ALTER TABLE matriculas DROP CONSTRAINT IF EXISTS matriculas_status_check;
ALTER TABLE matriculas ADD CONSTRAINT matriculas_status_check
  CHECK (status IN ('pendente', 'confirmado', 'rescindido'));

-- ── 6. Storage: bucket público de fotos (avatares de pessoas e alunos) ───────

INSERT INTO storage.buckets (id, name, public)
VALUES ('avatares', 'avatares', true)
ON CONFLICT (id) DO NOTHING;

-- ── 7. Corrige trigger de disciplinas ao aceitar convite ─────────────────────
-- A migration 017 trocou o unique de professor_disciplinas para
-- (professor_id, disciplina_id, segmento); o ON CONFLICT antigo quebrou.
-- Além disso, as disciplinas agora são gravadas já no cadastro do professor —
-- o trigger só precisa cobrir convites antigos sem vínculos criados.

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

    IF prof_id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM professor_disciplinas WHERE professor_id = prof_id)
    THEN
      INSERT INTO professor_disciplinas (escola_id, professor_id, disciplina_id, segmento)
        SELECT NEW.escola_id, prof_id, unnest(NEW.disciplinas_ids), ''
        ON CONFLICT (professor_id, disciplina_id, segmento) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
