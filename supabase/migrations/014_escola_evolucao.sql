-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 014: evolução do cadastro de escola
--
-- Segmentos de atuação, presença digital, segmentos por disciplina
-- e tabela de documentos da escola.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Segmentos de atuação da escola ────────────────────────────────────────

ALTER TABLE escolas
  ADD COLUMN IF NOT EXISTS segmentos TEXT[] NOT NULL DEFAULT '{}';

-- ── 2. Presença digital ───────────────────────────────────────────────────────

ALTER TABLE escolas
  ADD COLUMN IF NOT EXISTS instagram_url TEXT;

ALTER TABLE escolas
  ADD COLUMN IF NOT EXISTS site_url TEXT;

-- ── 3. Segmentos por disciplina ───────────────────────────────────────────────
-- Array vazio = disciplina disponível em todos os segmentos da escola.

ALTER TABLE disciplinas
  ADD COLUMN IF NOT EXISTS segmentos TEXT[] NOT NULL DEFAULT '{}';

-- ── 4. Documentos da escola ───────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS escola_documentos (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id     UUID        NOT NULL REFERENCES escolas(id)  ON DELETE CASCADE,
  nome          TEXT        NOT NULL,
  storage_path  TEXT        NOT NULL,
  tipo_arquivo  TEXT,
  tamanho_bytes BIGINT,
  interno       BOOLEAN     NOT NULL DEFAULT false,
  -- Vazio = todos os segmentos (relevante quando interno = false)
  segmentos     TEXT[]      NOT NULL DEFAULT '{}',
  criado_por    UUID        REFERENCES perfis(id),
  criado_em     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE escola_documentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "escola_documentos_escola" ON escola_documentos
  FOR ALL USING (escola_id = minha_escola_id());

GRANT ALL ON TABLE escola_documentos TO anon, authenticated, service_role;

-- ── 5. Bucket de armazenamento para documentos da escola ─────────────────────
-- Bucket privado; acesso via URL assinada gerada pelo servidor.

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('escola-docs', 'escola-docs', false, 10485760)
ON CONFLICT (id) DO NOTHING;

-- Política: usuário autenticado lê/escreve somente na pasta de sua escola.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'escola_docs_all'
  ) THEN
    CREATE POLICY "escola_docs_all" ON storage.objects
      FOR ALL TO authenticated
      USING (
        bucket_id = 'escola-docs' AND
        (storage.foldername(name))[1] = (
          SELECT p.escola_id::text FROM perfis p WHERE p.id = auth.uid() LIMIT 1
        )
      )
      WITH CHECK (
        bucket_id = 'escola-docs' AND
        (storage.foldername(name))[1] = (
          SELECT p.escola_id::text FROM perfis p WHERE p.id = auth.uid() LIMIT 1
        )
      );
  END IF;
END $$;
