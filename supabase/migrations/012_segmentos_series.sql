-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 012: tabela de referência de séries por segmento
--
-- Tabela de controle do sistema (sem escola_id, sem RLS).
-- vigente_ate NULL = vigente indefinidamente.
-- Ao mudar a estrutura pedagógica, adicione nova linha com vigente_de = data
-- de início da vigência e encerre a antiga com vigente_ate = data anterior.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS segmentos_series (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  segmento    TEXT        NOT NULL,
  serie       TEXT        NOT NULL,
  ordem       INT         NOT NULL,
  vigente_de  DATE        NOT NULL DEFAULT CURRENT_DATE,
  vigente_ate DATE,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (segmento, serie, vigente_de)
);

-- Acesso de leitura para qualquer perfil autenticado (tabela pública do sistema)
GRANT SELECT ON TABLE segmentos_series TO anon, authenticated, service_role;

-- ── Seed: estrutura pedagógica brasileira vigente ────────────────────────────

INSERT INTO segmentos_series (segmento, serie, ordem, vigente_de) VALUES
  -- Educação Infantil
  ('Educação Infantil', 'Berçário', 1, '2025-01-01'),
  ('Educação Infantil', 'Grupo 1',  2, '2025-01-01'),
  ('Educação Infantil', 'Grupo 2',  3, '2025-01-01'),
  ('Educação Infantil', 'Grupo 3',  4, '2025-01-01'),
  ('Educação Infantil', 'Grupo 4',  5, '2025-01-01'),
  ('Educação Infantil', 'Grupo 5',  6, '2025-01-01'),
  ('Educação Infantil', '1º ano',   7, '2025-01-01'),

  -- Fundamental I
  ('Fundamental I', '2º ano', 1, '2025-01-01'),
  ('Fundamental I', '3º ano', 2, '2025-01-01'),
  ('Fundamental I', '4º ano', 3, '2025-01-01'),
  ('Fundamental I', '5º ano', 4, '2025-01-01'),

  -- Fundamental II
  ('Fundamental II', '6º ano', 1, '2025-01-01'),
  ('Fundamental II', '7º ano', 2, '2025-01-01'),
  ('Fundamental II', '8º ano', 3, '2025-01-01'),
  ('Fundamental II', '9º ano', 4, '2025-01-01'),

  -- Ensino Médio
  ('Ensino Médio', '1º ano', 1, '2025-01-01'),
  ('Ensino Médio', '2º ano', 2, '2025-01-01'),
  ('Ensino Médio', '3º ano', 3, '2025-01-01')

ON CONFLICT (segmento, serie, vigente_de) DO NOTHING;
