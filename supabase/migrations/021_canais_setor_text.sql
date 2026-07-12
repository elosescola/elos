-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 021: canais.setor de enum para TEXT
--
-- A migration 015 removeu a check constraint de canais.setor para permitir
-- slugs arbitrários (setores personalizados e novos setores fixos), mas a
-- coluna era do tipo enum setor_canal, que continuava rejeitando qualquer
-- valor fora da lista original — portaria, tesouraria, alimentacao, cozinha,
-- seguranca e todos os personalizados falhavam na criação do canal.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE canais ALTER COLUMN setor TYPE TEXT USING setor::TEXT;

DROP TYPE IF EXISTS setor_canal;
