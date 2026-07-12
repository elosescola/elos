-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 022: observações gerais do setor
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE setores ADD COLUMN IF NOT EXISTS observacoes TEXT;
