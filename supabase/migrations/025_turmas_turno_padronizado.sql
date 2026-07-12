-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 025: turmas.turno — valores padronizados
--
-- O cadastro de turmas passa a oferecer os mesmos turnos institucionais já
-- usados em escolas.turnos e professores (Matutino, Vespertino, Noturno,
-- Integral Manhã, Integral Tarde) em vez da lista genérica anterior
-- (Manhã, Tarde, Noturno, Integral). Backfill dos valores já gravados:
-- "Integral" não distinguia manhã/tarde — assume-se Integral Manhã por ser
-- o período mais comum; revisar manualmente turmas afetadas se necessário.
-- ═══════════════════════════════════════════════════════════════════════════

UPDATE turmas SET turno = 'Matutino'       WHERE turno = 'Manhã';
UPDATE turmas SET turno = 'Vespertino'     WHERE turno = 'Tarde';
UPDATE turmas SET turno = 'Integral Manhã' WHERE turno = 'Integral';
