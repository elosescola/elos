-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 003: Cadastro de alunos, matrículas e financeiro
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Alunos ─────────────────────────────────────────────────────────────────
-- Registro administrativo do aluno, independente de conta no app.
-- perfil_id é preenchido automaticamente quando o aluno aceita o convite.

CREATE TABLE IF NOT EXISTS alunos (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id       UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  matricula       TEXT NOT NULL,
  nome            TEXT NOT NULL,
  cpf             TEXT,
  data_nascimento DATE,
  telefone        TEXT,
  email           TEXT,
  endereco        JSONB DEFAULT '{}',
  -- Link opcional para conta no app (preenchido ao aceitar convite)
  perfil_id       UUID REFERENCES perfis(id) ON DELETE SET NULL,
  ativo           BOOLEAN DEFAULT true,
  criado_em       TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em   TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(escola_id, matricula)
);

CREATE INDEX IF NOT EXISTS idx_alunos_escola  ON alunos(escola_id);
CREATE INDEX IF NOT EXISTS idx_alunos_perfil  ON alunos(perfil_id);
CREATE INDEX IF NOT EXISTS idx_alunos_nome    ON alunos(escola_id, nome);

ALTER TABLE alunos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "alunos_escola" ON alunos
  FOR ALL USING (escola_id = minha_escola_id());

GRANT ALL ON TABLE alunos TO anon, authenticated, service_role;

-- ── 2. Responsáveis do aluno ──────────────────────────────────────────────────
-- Independente de conta no app. perfil_id preenchido ao aceitar convite.

CREATE TABLE IF NOT EXISTS aluno_responsaveis (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id              UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  aluno_id               UUID NOT NULL REFERENCES alunos(id)  ON DELETE CASCADE,
  nome                   TEXT NOT NULL,
  cpf                    TEXT,
  telefone               TEXT,
  email                  TEXT,
  grau_parentesco        TEXT NOT NULL DEFAULT 'Responsável',
  responsavel_financeiro BOOLEAN DEFAULT false,
  -- Link opcional para conta no app
  perfil_id              UUID REFERENCES perfis(id) ON DELETE SET NULL,
  criado_em              TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_aluno_resp_aluno  ON aluno_responsaveis(aluno_id);
CREATE INDEX IF NOT EXISTS idx_aluno_resp_escola ON aluno_responsaveis(escola_id);

ALTER TABLE aluno_responsaveis ENABLE ROW LEVEL SECURITY;

CREATE POLICY "aluno_responsaveis_escola" ON aluno_responsaveis
  FOR ALL USING (escola_id = minha_escola_id());

GRANT ALL ON TABLE aluno_responsaveis TO anon, authenticated, service_role;

-- ── 3. Convites — colunas para rastrear cadastro ──────────────────────────────
-- Permite linkar o convite de volta ao registro administrativo do aluno/responsável.

ALTER TABLE convites
  ADD COLUMN IF NOT EXISTS aluno_cadastro_id       UUID REFERENCES alunos(id)             ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS responsavel_cadastro_id UUID REFERENCES aluno_responsaveis(id) ON DELETE SET NULL;

-- ── 4. Tipos de desconto ──────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS tipos_desconto (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id         UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  nome              TEXT NOT NULL,   -- "Irmãos", "Bolsa escola", "Funcionário"
  percentual_padrao NUMERIC(5,2) NOT NULL DEFAULT 0
    CHECK (percentual_padrao >= 0 AND percentual_padrao <= 100),
  ativo             BOOLEAN DEFAULT true,
  criado_em         TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(escola_id, nome)
);

CREATE INDEX IF NOT EXISTS idx_tipos_desc_escola ON tipos_desconto(escola_id);

ALTER TABLE tipos_desconto ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tipos_desconto_escola" ON tipos_desconto
  FOR ALL USING (escola_id = minha_escola_id());

GRANT ALL ON TABLE tipos_desconto TO anon, authenticated, service_role;

-- Descontos padrão inseridos automaticamente por escola (via trigger ou na criação)

-- ── 5. Matrículas ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS matriculas (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id       UUID NOT NULL REFERENCES escolas(id)    ON DELETE CASCADE,
  aluno_id        UUID NOT NULL REFERENCES alunos(id)     ON DELETE CASCADE,
  ano_letivo_id   UUID NOT NULL REFERENCES anos_letivos(id),
  turma_id        UUID REFERENCES turmas(id),
  valor_cheio     NUMERIC(10,2) NOT NULL CHECK (valor_cheio >= 0),
  valor_liquido   NUMERIC(10,2) NOT NULL CHECK (valor_liquido >= 0),
  dia_vencimento  INTEGER NOT NULL DEFAULT 10
    CHECK (dia_vencimento BETWEEN 1 AND 28),
  ativo           BOOLEAN DEFAULT true,
  criado_em       TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(aluno_id, ano_letivo_id)
);

CREATE INDEX IF NOT EXISTS idx_matriculas_escola    ON matriculas(escola_id);
CREATE INDEX IF NOT EXISTS idx_matriculas_aluno     ON matriculas(aluno_id);
CREATE INDEX IF NOT EXISTS idx_matriculas_turma     ON matriculas(turma_id);
CREATE INDEX IF NOT EXISTS idx_matriculas_ano       ON matriculas(ano_letivo_id);

ALTER TABLE matriculas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "matriculas_escola" ON matriculas
  FOR ALL USING (escola_id = minha_escola_id());

GRANT ALL ON TABLE matriculas TO anon, authenticated, service_role;

-- ── 6. Descontos aplicados à matrícula ────────────────────────────────────────

CREATE TABLE IF NOT EXISTS matricula_descontos (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  matricula_id     UUID NOT NULL REFERENCES matriculas(id)     ON DELETE CASCADE,
  tipo_desconto_id UUID NOT NULL REFERENCES tipos_desconto(id) ON DELETE RESTRICT,
  percentual       NUMERIC(5,2) NOT NULL
    CHECK (percentual >= 0 AND percentual <= 100),
  criado_em        TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(matricula_id, tipo_desconto_id)
);

ALTER TABLE matricula_descontos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "matricula_descontos_escola" ON matricula_descontos
  FOR ALL USING (
    matricula_id IN (
      SELECT id FROM matriculas WHERE escola_id = minha_escola_id()
    )
  );

GRANT ALL ON TABLE matricula_descontos TO anon, authenticated, service_role;

-- ── 7. Mensalidades ───────────────────────────────────────────────────────────

DO $$ BEGIN
  CREATE TYPE situacao_mensalidade AS ENUM ('a_vencer', 'pago', 'vencido');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS mensalidades (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id    UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  matricula_id UUID NOT NULL REFERENCES matriculas(id) ON DELETE CASCADE,
  mes          INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
  ano          INTEGER NOT NULL,
  valor        NUMERIC(10,2) NOT NULL CHECK (valor >= 0),
  vencimento   DATE NOT NULL,
  situacao     situacao_mensalidade NOT NULL DEFAULT 'a_vencer',
  pago_em      TIMESTAMPTZ,
  observacao   TEXT,
  criado_em    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(matricula_id, mes, ano)
);

CREATE INDEX IF NOT EXISTS idx_mensalidades_escola     ON mensalidades(escola_id);
CREATE INDEX IF NOT EXISTS idx_mensalidades_matricula  ON mensalidades(matricula_id);
CREATE INDEX IF NOT EXISTS idx_mensalidades_vencimento ON mensalidades(vencimento);
CREATE INDEX IF NOT EXISTS idx_mensalidades_situacao   ON mensalidades(escola_id, situacao);

ALTER TABLE mensalidades ENABLE ROW LEVEL SECURITY;

CREATE POLICY "mensalidades_escola" ON mensalidades
  FOR ALL USING (escola_id = minha_escola_id());

GRANT ALL ON TABLE mensalidades TO anon, authenticated, service_role;

-- ── 8. Serviços extras ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS servicos_extras (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  nome      TEXT NOT NULL,   -- "Café da manhã", "Almoço", "Natação"
  valor     NUMERIC(10,2) NOT NULL CHECK (valor >= 0),
  ativo     BOOLEAN DEFAULT true,
  criado_em TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(escola_id, nome)
);

ALTER TABLE servicos_extras ENABLE ROW LEVEL SECURITY;

CREATE POLICY "servicos_extras_escola" ON servicos_extras
  FOR ALL USING (escola_id = minha_escola_id());

GRANT ALL ON TABLE servicos_extras TO anon, authenticated, service_role;

-- ── 9. Serviços contratados por matrícula ─────────────────────────────────────

CREATE TABLE IF NOT EXISTS matricula_servicos (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  matricula_id UUID NOT NULL REFERENCES matriculas(id)     ON DELETE CASCADE,
  servico_id   UUID NOT NULL REFERENCES servicos_extras(id) ON DELETE RESTRICT,
  valor        NUMERIC(10,2) NOT NULL,  -- pode diferir do valor padrão
  ativo        BOOLEAN DEFAULT true,
  criado_em    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(matricula_id, servico_id)
);

ALTER TABLE matricula_servicos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "matricula_servicos_escola" ON matricula_servicos
  FOR ALL USING (
    matricula_id IN (
      SELECT id FROM matriculas WHERE escola_id = minha_escola_id()
    )
  );

GRANT ALL ON TABLE matricula_servicos TO anon, authenticated, service_role;

-- ── Trigger: atualizado_em em alunos ─────────────────────────────────────────

CREATE TRIGGER trg_alunos_upd
  BEFORE UPDATE ON alunos
  FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();
