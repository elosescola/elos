-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 015: evolução dos setores
--
-- Setores personalizados por escola, funções/cargos por setor,
-- contatos do setor, e renomeação Direção → Diretoria.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Remover restrição de slugs fixos ──────────────────────────────────────
-- Setores personalizados da escola precisam de slugs arbitrários.

ALTER TABLE setores DROP CONSTRAINT IF EXISTS setores_slug_valido;

-- ── 2. Tipo do setor ──────────────────────────────────────────────────────────
-- 'padrao'        = setores do sistema com ícone e perfil pré-definidos
-- 'personalizado' = criados livremente pela escola

ALTER TABLE setores
  ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT 'padrao'
  CONSTRAINT setores_tipo_valido CHECK (tipo IN ('padrao', 'personalizado'));

-- ── 3. Contatos do setor ──────────────────────────────────────────────────────

ALTER TABLE setores
  ADD COLUMN IF NOT EXISTS telefones TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE setores
  ADD COLUMN IF NOT EXISTS emails TEXT[] NOT NULL DEFAULT '{}';

-- ── 4. Renomear Direção → Diretoria nos registros existentes ─────────────────

UPDATE setores
  SET nome = 'Diretoria'
  WHERE slug = 'direcao' AND nome ILIKE '%dire%';

-- ── 5. Funções/cargos por setor ───────────────────────────────────────────────
-- Exemplo: Coordenação → "Coordenadora", "Auxiliar de Coordenação"
--          Diretoria   → "Diretora Pedagógica", "Diretora Financeira"

CREATE TABLE IF NOT EXISTS setor_funcoes (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  setor_id   UUID        NOT NULL REFERENCES setores(id) ON DELETE CASCADE,
  nome       TEXT        NOT NULL,
  ativo      BOOLEAN     NOT NULL DEFAULT true,
  criado_em  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(setor_id, nome)
);

CREATE INDEX IF NOT EXISTS idx_setor_funcoes_setor ON setor_funcoes(setor_id);

ALTER TABLE setor_funcoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "setor_funcoes_leitura" ON setor_funcoes
  FOR SELECT USING (
    setor_id IN (SELECT id FROM setores WHERE escola_id = minha_escola_id())
  );

CREATE POLICY "setor_funcoes_escrita_admin" ON setor_funcoes
  FOR ALL USING (
    setor_id IN (SELECT id FROM setores WHERE escola_id = minha_escola_id())
    AND meu_perfil() IN ('diretor', 'coordenador', 'secretaria')
  );

GRANT ALL ON TABLE setor_funcoes TO anon, authenticated, service_role;

-- ── 6. Função do membro no setor ─────────────────────────────────────────────

ALTER TABLE setor_membros
  ADD COLUMN IF NOT EXISTS funcao_id UUID REFERENCES setor_funcoes(id) ON DELETE SET NULL;

-- ── 7. Função no convite (para definir a função no momento do cadastro) ───────

ALTER TABLE convites
  ADD COLUMN IF NOT EXISTS funcao_id UUID REFERENCES setor_funcoes(id) ON DELETE SET NULL;

-- ── 8. Remover restrição fixa de setor em canais ─────────────────────────────
-- Setores personalizados têm slugs arbitrários como valor de canal.setor.

DO $$
BEGIN
  ALTER TABLE canais DROP CONSTRAINT canais_setor_valido;
EXCEPTION WHEN undefined_object THEN NULL;
END $$;
