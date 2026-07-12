-- 004_setores.sql
-- Setores da escola: grupos permanentes de atendimento (Secretaria, Coordenação…)
-- Canais de grupo são criados junto com cada setor; pessoas mudam, setor e histórico permanecem.

CREATE TABLE IF NOT EXISTS setores (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id   UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  slug        TEXT NOT NULL,
  nome        TEXT NOT NULL,
  descricao   TEXT,
  icone       TEXT NOT NULL DEFAULT 'ti-users-group',
  canal_id    UUID REFERENCES canais(id),
  ativo       BOOLEAN DEFAULT true,
  criado_em   TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(escola_id, slug),
  CONSTRAINT setores_slug_valido CHECK (
    slug IN ('secretaria', 'coordenacao', 'direcao', 'cantina', 'biblioteca', 'psicologia')
  )
);

CREATE TABLE IF NOT EXISTS setor_membros (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  setor_id    UUID NOT NULL REFERENCES setores(id) ON DELETE CASCADE,
  usuario_id  UUID NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  papel       TEXT NOT NULL DEFAULT 'membro',
  ativo       BOOLEAN DEFAULT true,
  criado_em   TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(setor_id, usuario_id),
  CONSTRAINT setor_membros_papel_valido CHECK (papel IN ('membro', 'responsavel'))
);

CREATE INDEX IF NOT EXISTS idx_setores_escola        ON setores(escola_id);
CREATE INDEX IF NOT EXISTS idx_setores_canal         ON setores(canal_id);
CREATE INDEX IF NOT EXISTS idx_setor_membros_setor   ON setor_membros(setor_id);
CREATE INDEX IF NOT EXISTS idx_setor_membros_usuario ON setor_membros(usuario_id);

ALTER TABLE setores       ENABLE ROW LEVEL SECURITY;
ALTER TABLE setor_membros ENABLE ROW LEVEL SECURITY;

-- Qualquer membro da escola pode ver os setores (para saber a quem recorrer)
CREATE POLICY "setores_leitura" ON setores
  FOR SELECT USING (escola_id = minha_escola_id());

-- Qualquer membro pode ver quem pertence a cada setor
CREATE POLICY "setor_membros_leitura" ON setor_membros
  FOR SELECT USING (
    setor_id IN (SELECT id FROM setores WHERE escola_id = minha_escola_id())
  );

-- Apenas admins gerenciam setores e membros
CREATE POLICY "setores_escrita_admin" ON setores
  FOR ALL USING (
    escola_id = minha_escola_id()
    AND meu_perfil() IN ('diretor', 'coordenador', 'secretaria')
  );

CREATE POLICY "setor_membros_escrita_admin" ON setor_membros
  FOR ALL USING (
    setor_id IN (SELECT id FROM setores WHERE escola_id = minha_escola_id())
    AND meu_perfil() IN ('diretor', 'coordenador', 'secretaria')
  );
