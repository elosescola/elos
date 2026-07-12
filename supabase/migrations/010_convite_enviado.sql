-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 010: convites.enviado + convites.disciplinas_ids
--
-- enviado = false → registro salvo, e-mail ainda não disparado
-- enviado = true  → e-mail de convite já enviado (comportamento anterior)
--
-- disciplinas_ids → UUIDs das disciplinas pré-selecionadas para professores,
--   migrados para professor_disciplinas ao aceitar o convite.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE convites
  ADD COLUMN IF NOT EXISTS enviado        BOOLEAN  NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS disciplinas_ids UUID[]   NOT NULL DEFAULT '{}';
