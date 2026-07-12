-- Segmento de atuação e observações para professores/colaboradores
ALTER TABLE perfis
  ADD COLUMN IF NOT EXISTS segmentos_atuacao JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS observacoes TEXT;

ALTER TABLE convites
  ADD COLUMN IF NOT EXISTS segmentos_atuacao JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS observacoes TEXT;
