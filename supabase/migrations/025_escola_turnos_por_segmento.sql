-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 025: turnos de atendimento por segmento
--
-- Os turnos de atendimento (e seus horários) passam a ser configurados por
-- segmento, não mais um único conjunto para a escola inteira — a Educação
-- Infantil pode atender em período Integral enquanto o Ensino Médio atende
-- só no Matutino, por exemplo.
--
-- Formato anterior: [{ slug, hora_inicio, hora_fim }]
-- Formato novo:      [{ segmento, slug, hora_inicio, hora_fim }]
--
-- Backfill: cada turno já cadastrado é replicado para cada segmento que a
-- escola já atende (mesmo horário que valia para a escola toda). Escolas sem
-- segmentos definidos ficam com o array vazio, aguardando novo preenchimento.
-- ═══════════════════════════════════════════════════════════════════════════

UPDATE escolas
   SET turnos = (
     SELECT COALESCE(jsonb_agg(turno || jsonb_build_object('segmento', segmento)), '[]'::jsonb)
       FROM jsonb_array_elements(escolas.turnos) AS turno
       CROSS JOIN unnest(escolas.segmentos) AS segmento
   )
 WHERE jsonb_array_length(turnos) > 0
   AND array_length(segmentos, 1) > 0;

UPDATE escolas
   SET turnos = '[]'::jsonb
 WHERE jsonb_array_length(turnos) > 0
   AND (segmentos IS NULL OR array_length(segmentos, 1) IS NULL);
