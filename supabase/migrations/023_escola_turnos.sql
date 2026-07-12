-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 023: turnos de atendimento da escola
--
-- Quais turnos a escola atende (Matutino, Vespertino, Noturno, Integral
-- Manhã, Integral Tarde), cada um com horário de início e fim.
-- Array de objetos { slug, hora_inicio, hora_fim }; ausência de um slug no
-- array = a escola não atende aquele turno (mesmo padrão de "vazio = todos/
-- nenhum" já usado em escolas.segmentos e disciplinas.segmentos).
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE escolas
  ADD COLUMN IF NOT EXISTS turnos JSONB NOT NULL DEFAULT '[]';
