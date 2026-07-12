-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 016: chat — categorias e registro de anexos
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Categorias de anexo ────────────────────────────────────────────────
-- Defaults do sistema têm escola_id IS NULL.
-- Escolas podem criar categorias próprias.

CREATE TABLE IF NOT EXISTS categorias_anexo (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id   UUID        REFERENCES escolas(id) ON DELETE CASCADE,
  slug        TEXT        NOT NULL,
  nome        TEXT        NOT NULL,
  icone       TEXT        NOT NULL DEFAULT 'ti-paperclip',
  is_sistema  BOOLEAN     NOT NULL DEFAULT false,
  ativo       BOOLEAN     NOT NULL DEFAULT true,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- índice único que trata NULL como distinto (escola_id IS NULL = sistema)
CREATE UNIQUE INDEX IF NOT EXISTS idx_categorias_anexo_escola_slug
  ON categorias_anexo (COALESCE(escola_id::TEXT, ''), slug);

ALTER TABLE categorias_anexo ENABLE ROW LEVEL SECURITY;

CREATE POLICY "categorias_anexo_leitura" ON categorias_anexo
  FOR SELECT USING (
    escola_id IS NULL
    OR escola_id = minha_escola_id()
  );

CREATE POLICY "categorias_anexo_admin" ON categorias_anexo
  FOR ALL USING (
    escola_id = minha_escola_id()
    AND meu_perfil() IN ('diretor', 'coordenador', 'secretaria')
    AND NOT is_sistema
  )
  WITH CHECK (
    escola_id = minha_escola_id()
    AND NOT is_sistema
  );

GRANT ALL ON TABLE categorias_anexo TO anon, authenticated, service_role;

INSERT INTO categorias_anexo (slug, nome, icone, is_sistema) VALUES
  ('foto',        'Foto',           'ti-photo',            true),
  ('documento',   'Documento',      'ti-file-text',        true),
  ('autorizacao', 'Autorização',    'ti-clipboard-check',  true),
  ('declaracao',  'Declaração',     'ti-certificate',      true),
  ('circular',    'Circular',       'ti-mail',             true),
  ('relatorio',   'Relatório',      'ti-chart-bar',        true),
  ('comprovante', 'Comprovante',    'ti-receipt',          true),
  ('laudo',       'Laudo médico',   'ti-stethoscope',      true),
  ('outros',      'Outros',         'ti-paperclip',        true)
ON CONFLICT DO NOTHING;

-- ── 2. Registro de anexos de mensagens ────────────────────────────────────
-- Cada arquivo enviado gera um registro aqui, permitindo busca por
-- categoria e descrição sem varrer o JSONB de mensagens.

CREATE TABLE IF NOT EXISTS mensagem_anexos (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  mensagem_id     UUID        NOT NULL REFERENCES mensagens(id) ON DELETE CASCADE,
  canal_id        UUID        NOT NULL REFERENCES canais(id) ON DELETE CASCADE,
  escola_id       UUID        NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  remetente_id    UUID        NOT NULL REFERENCES perfis(id),
  categoria_id    UUID        REFERENCES categorias_anexo(id),
  descricao       TEXT,
  nome_arquivo    TEXT        NOT NULL,
  storage_path    TEXT        NOT NULL,
  tipo_mime       TEXT,
  tamanho_bytes   BIGINT,
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mensagem_anexos_canal
  ON mensagem_anexos(canal_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS idx_mensagem_anexos_mensagem
  ON mensagem_anexos(mensagem_id);
CREATE INDEX IF NOT EXISTS idx_mensagem_anexos_categoria
  ON mensagem_anexos(categoria_id);

ALTER TABLE mensagem_anexos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "mensagem_anexos_leitura" ON mensagem_anexos
  FOR SELECT USING (
    escola_id = minha_escola_id()
    AND canal_id IN (
      SELECT canal_id FROM canal_participantes
      WHERE usuario_id = auth.uid() AND ativo = true
    )
  );

CREATE POLICY "mensagem_anexos_insert" ON mensagem_anexos
  FOR INSERT WITH CHECK (
    escola_id = minha_escola_id()
    AND remetente_id = auth.uid()
    AND canal_id IN (
      SELECT canal_id FROM canal_participantes
      WHERE usuario_id = auth.uid() AND ativo = true
    )
  );

GRANT ALL ON TABLE mensagem_anexos TO anon, authenticated, service_role;

-- ── 3. Storage bucket para anexos do chat ─────────────────────────────────

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'chat-anexos',
  'chat-anexos',
  false,
  52428800,
  ARRAY[
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'video/mp4', 'video/quicktime', 'video/webm'
  ]
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "chat_anexos_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-anexos');

CREATE POLICY "chat_anexos_leitura" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'chat-anexos');

CREATE POLICY "chat_anexos_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'chat-anexos');
