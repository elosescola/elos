-- ═══════════════════════════════════════════════════════════════════════════
-- ELOS — Migration 001: Schema completo
-- Cobre: escolas, usuários, vínculos, convites, canais, mensagens,
--        tarefas, chamadas, QR codes, notas, stripe, radar
-- ═══════════════════════════════════════════════════════════════════════════

-- Extensões necessárias
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- ── ENUMS ────────────────────────────────────────────────────────────────────

CREATE TYPE perfil_usuario AS ENUM (
  'diretor', 'coordenador', 'professor', 'secretaria',
  'biblioteca', 'cantina', 'porteiro', 'aluno', 'responsavel'
);

CREATE TYPE status_convite AS ENUM ('pendente', 'aceito', 'expirado', 'cancelado');

CREATE TYPE tipo_canal AS ENUM ('individual', 'transmissao', 'grupo');

CREATE TYPE setor_canal AS ENUM (
  'professor', 'secretaria', 'coordenacao', 'cantina',
  'biblioteca', 'psicologia', 'direcao', 'geral',
  'aluno', 'responsavel', 'funcionario', 'turma', 'grupo'
);

CREATE TYPE tipo_mensagem AS ENUM (
  'texto', 'atividade', 'registro', 'comunicado',
  'cardapio', 'sistema', 'arquivo'
);

CREATE TYPE categoria_atividade AS ENUM ('tarefa', 'prova', 'trabalho', 'material');

CREATE TYPE status_atividade AS ENUM ('pendente', 'entregue', 'atrasada', 'cancelada');

CREATE TYPE tipo_registro AS ENUM ('nota', 'falta', 'ocorrencia');

CREATE TYPE destinatario_msg AS ENUM ('aluno', 'responsavel', 'ambos');

CREATE TYPE plano_escola AS ENUM ('trial', 'base', 'pro');

CREATE TYPE status_assinatura AS ENUM ('ativa', 'cancelada', 'inadimplente', 'trial');

-- ── TABELAS GLOBAIS (schema public) ─────────────────────────────────────────

-- Escolas
CREATE TABLE escolas (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome          TEXT NOT NULL,
  slug          TEXT UNIQUE NOT NULL,
  cnpj          TEXT,
  email         TEXT NOT NULL,
  telefone      TEXT,
  endereco      JSONB,
  logo_url      TEXT,
  ativo         BOOLEAN DEFAULT true,
  -- Stripe
  stripe_customer_id     TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  plano                  plano_escola DEFAULT 'trial',
  status_assinatura      status_assinatura DEFAULT 'trial',
  trial_fim              TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '30 days'),
  -- Configurações
  configuracoes JSONB DEFAULT '{
    "modulos": {
      "biblioteca": true,
      "cantina": true,
      "psicologia": false,
      "ia_assistente": true,
      "radar_atencao": true,
      "qr_saida": true
    },
    "notificacoes": {
      "falta_automatica": true,
      "prazo_tarefa": true,
      "nota_lancada": true
    }
  }'::jsonb,
  criado_em     TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

-- Perfis de usuário (extensão do auth.users do Supabase)
CREATE TABLE perfis (
  id            UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  escola_id     UUID REFERENCES escolas(id) ON DELETE CASCADE,
  nome          TEXT NOT NULL,
  email         TEXT NOT NULL,
  telefone      TEXT,
  avatar_url    TEXT,
  perfil        perfil_usuario NOT NULL,
  ativo         BOOLEAN DEFAULT true,
  ultimo_acesso TIMESTAMPTZ,
  criado_em     TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

-- Índices
CREATE INDEX idx_perfis_escola ON perfis(escola_id);
CREATE INDEX idx_perfis_email ON perfis(email);
CREATE INDEX idx_perfis_perfil ON perfis(perfil);

-- ── ESTRUTURA ESCOLAR ─────────────────────────────────────────────────────────

CREATE TABLE anos_letivos (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  ano       INTEGER NOT NULL,
  ativo     BOOLEAN DEFAULT true,
  inicio    DATE,
  fim       DATE,
  criado_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE turmas (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id    UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  ano_letivo_id UUID REFERENCES anos_letivos(id),
  nome         TEXT NOT NULL, -- ex: "6ºA"
  serie        TEXT NOT NULL, -- ex: "6º ano"
  segmento     TEXT NOT NULL, -- ex: "Fundamental II"
  turno        TEXT NOT NULL DEFAULT 'Manhã',
  ativo        BOOLEAN DEFAULT true,
  criado_em    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_turmas_escola ON turmas(escola_id);

CREATE TABLE disciplinas (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  nome      TEXT NOT NULL,
  ativo     BOOLEAN DEFAULT true,
  criado_em TIMESTAMPTZ DEFAULT NOW()
);

-- ── VÍNCULOS ──────────────────────────────────────────────────────────────────

-- Vínculo professor ↔ turma ↔ disciplina
CREATE TABLE vinculos_professor (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id     UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  professor_id  UUID NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  turma_id      UUID NOT NULL REFERENCES turmas(id) ON DELETE CASCADE,
  disciplina_id UUID NOT NULL REFERENCES disciplinas(id) ON DELETE CASCADE,
  ativo         BOOLEAN DEFAULT true,
  criado_em     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(professor_id, turma_id, disciplina_id)
);

-- Vínculo aluno ↔ turma
CREATE TABLE vinculos_aluno (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  aluno_id  UUID NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  turma_id  UUID NOT NULL REFERENCES turmas(id) ON DELETE CASCADE,
  numero    INTEGER, -- número na chamada
  ativo     BOOLEAN DEFAULT true,
  criado_em TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(aluno_id, turma_id)
);

-- Vínculo responsável ↔ aluno
CREATE TABLE vinculos_responsavel (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id       UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  responsavel_id  UUID NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  aluno_id        UUID NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  grau_parentesco TEXT NOT NULL DEFAULT 'Responsável',
  principal       BOOLEAN DEFAULT false,
  pode_buscar     BOOLEAN DEFAULT true,
  criado_em       TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(responsavel_id, aluno_id)
);

-- ── CONVITES ──────────────────────────────────────────────────────────────────

CREATE TABLE convites (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id   UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  email       TEXT NOT NULL,
  perfil      perfil_usuario NOT NULL,
  token       TEXT UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(32), 'hex'),
  status      status_convite DEFAULT 'pendente',
  -- Dados pré-preenchidos
  nome        TEXT,
  turma_id    UUID REFERENCES turmas(id),
  aluno_id    UUID REFERENCES perfis(id), -- para convite de responsável
  -- Controle
  criado_por  UUID REFERENCES perfis(id),
  aceito_por  UUID REFERENCES perfis(id),
  expira_em   TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '7 days'),
  aceito_em   TIMESTAMPTZ,
  criado_em   TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_convites_token ON convites(token);
CREATE INDEX idx_convites_escola ON convites(escola_id);
CREATE INDEX idx_convites_email ON convites(email);

-- ── CANAIS DE COMUNICAÇÃO ─────────────────────────────────────────────────────

CREATE TABLE canais (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id   UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  tipo        tipo_canal NOT NULL,
  setor       setor_canal NOT NULL,
  nome        TEXT NOT NULL,
  descricao   TEXT,
  -- Para canais de turma/disciplina
  turma_id    UUID REFERENCES turmas(id),
  disciplina_id UUID REFERENCES disciplinas(id),
  -- Metadados
  ia_ativa    BOOLEAN DEFAULT false,
  ia_config   JSONB DEFAULT '{}', -- system prompt, base de conhecimento
  criado_por  UUID REFERENCES perfis(id),
  ativo       BOOLEAN DEFAULT true,
  criado_em   TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_canais_escola ON canais(escola_id);
CREATE INDEX idx_canais_turma ON canais(turma_id);

-- Participantes de cada canal
CREATE TABLE canal_participantes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  canal_id   UUID NOT NULL REFERENCES canais(id) ON DELETE CASCADE,
  usuario_id UUID NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  papel      TEXT DEFAULT 'membro', -- membro | admin | readonly
  ativo      BOOLEAN DEFAULT true,
  criado_em  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(canal_id, usuario_id)
);

CREATE INDEX idx_canal_part_canal ON canal_participantes(canal_id);
CREATE INDEX idx_canal_part_usuario ON canal_participantes(usuario_id);

-- Mensagens
CREATE TABLE mensagens (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  canal_id      UUID NOT NULL REFERENCES canais(id) ON DELETE CASCADE,
  escola_id     UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  autor_id      UUID REFERENCES perfis(id),
  autor_tipo    TEXT NOT NULL DEFAULT 'humano', -- humano | ia | sistema
  tipo          tipo_mensagem NOT NULL DEFAULT 'texto',
  conteudo      TEXT,
  -- Para mensagens estruturadas (atividade, registro, comunicado)
  payload       JSONB DEFAULT '{}',
  -- Destinatário no contexto de lista de transmissão
  destinatario  destinatario_msg DEFAULT 'ambos',
  -- Anexos
  anexos        JSONB DEFAULT '[]',
  -- Controle
  editada       BOOLEAN DEFAULT false,
  deletada      BOOLEAN DEFAULT false,
  resposta_para UUID REFERENCES mensagens(id),
  criado_em     TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_mensagens_canal ON mensagens(canal_id);
CREATE INDEX idx_mensagens_escola ON mensagens(escola_id);
CREATE INDEX idx_mensagens_autor ON mensagens(autor_id);
CREATE INDEX idx_mensagens_criado ON mensagens(criado_em DESC);

-- Leituras de mensagem
CREATE TABLE mensagens_leituras (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mensagem_id UUID NOT NULL REFERENCES mensagens(id) ON DELETE CASCADE,
  usuario_id  UUID NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  lida_em     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(mensagem_id, usuario_id)
);

CREATE INDEX idx_leituras_usuario ON mensagens_leituras(usuario_id);
CREATE INDEX idx_leituras_mensagem ON mensagens_leituras(mensagem_id);

-- ── ATIVIDADES (tarefas, provas, trabalhos, materiais) ───────────────────────

CREATE TABLE atividades (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id     UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  canal_id      UUID NOT NULL REFERENCES canais(id),
  professor_id  UUID NOT NULL REFERENCES perfis(id),
  turma_id      UUID NOT NULL REFERENCES turmas(id),
  disciplina_id UUID NOT NULL REFERENCES disciplinas(id),
  categoria     categoria_atividade NOT NULL,
  titulo        TEXT NOT NULL,
  descricao     TEXT,
  data_evento   DATE, -- prazo de entrega ou data da prova
  anexos        JSONB DEFAULT '[]',
  -- Vínculo com material
  material_id   UUID, -- self-reference resolvida abaixo
  -- Controle
  ativo         BOOLEAN DEFAULT true,
  criado_em     TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_atividades_escola ON atividades(escola_id);
CREATE INDEX idx_atividades_turma ON atividades(turma_id);
CREATE INDEX idx_atividades_professor ON atividades(professor_id);

-- Entregas de atividade por aluno
CREATE TABLE entregas (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  atividade_id UUID NOT NULL REFERENCES atividades(id) ON DELETE CASCADE,
  aluno_id     UUID NOT NULL REFERENCES perfis(id),
  status       status_atividade DEFAULT 'pendente',
  entregue_em  TIMESTAMPTZ,
  nota         NUMERIC(4,2),
  feedback     TEXT,
  anexos       JSONB DEFAULT '[]',
  criado_em    TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(atividade_id, aluno_id)
);

-- ── CHAMADA / PRESENÇA ────────────────────────────────────────────────────────

CREATE TABLE chamadas (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id     UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  turma_id      UUID NOT NULL REFERENCES turmas(id),
  disciplina_id UUID NOT NULL REFERENCES disciplinas(id),
  professor_id  UUID NOT NULL REFERENCES perfis(id),
  data          DATE NOT NULL DEFAULT CURRENT_DATE,
  horario       TEXT,
  status        TEXT DEFAULT 'aberta', -- aberta | fechada
  criado_em     TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_chamadas_turma ON chamadas(turma_id, data);

CREATE TABLE presencas (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chamada_id  UUID NOT NULL REFERENCES chamadas(id) ON DELETE CASCADE,
  aluno_id    UUID NOT NULL REFERENCES perfis(id),
  presente    BOOLEAN NOT NULL DEFAULT true,
  justificada BOOLEAN DEFAULT false,
  motivo      TEXT,
  criado_em   TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(chamada_id, aluno_id)
);

-- ── REGISTROS DO ALUNO (notas, faltas avulsas, ocorrências) ──────────────────

CREATE TABLE registros_aluno (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id      UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  aluno_id       UUID NOT NULL REFERENCES perfis(id),
  professor_id   UUID NOT NULL REFERENCES perfis(id),
  disciplina_id  UUID REFERENCES disciplinas(id),
  tipo           tipo_registro NOT NULL,
  descricao      TEXT NOT NULL,
  valor          NUMERIC(4,2), -- para notas
  bimestre       INTEGER,      -- 1,2,3,4
  data           DATE DEFAULT CURRENT_DATE,
  -- Visibilidade
  visivel_aluno       BOOLEAN DEFAULT true,
  visivel_responsavel BOOLEAN DEFAULT true,
  -- Notificação
  notificar      destinatario_msg DEFAULT 'ambos',
  notificado_em  TIMESTAMPTZ,
  criado_em      TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_registros_aluno ON registros_aluno(aluno_id);
CREATE INDEX idx_registros_escola ON registros_aluno(escola_id);

-- Anotações particulares (só o professor vê)
CREATE TABLE anotacoes_professor (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id    UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  professor_id UUID NOT NULL REFERENCES perfis(id),
  aluno_id     UUID NOT NULL REFERENCES perfis(id),
  texto        TEXT NOT NULL,
  data         DATE DEFAULT CURRENT_DATE,
  criado_em    TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

-- ── ROTINA CRECHE ─────────────────────────────────────────────────────────────

CREATE TABLE rotinas_diarias (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id    UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  aluno_id     UUID NOT NULL REFERENCES perfis(id),
  professor_id UUID NOT NULL REFERENCES perfis(id),
  data         DATE NOT NULL DEFAULT CURRENT_DATE,
  -- Dados
  humor        TEXT, -- bem, agitado, triste, cansado
  sono_inicio  TIME,
  sono_fim     TIME,
  alimentacao  JSONB DEFAULT '{}', -- { refeicao: string, comeu: 'tudo'|'pouco'|'nao_comeu' }
  higiene      JSONB DEFAULT '[]', -- [{ tipo: 'fralda'|'banho', horario: '...' }]
  observacoes  TEXT,
  fotos        JSONB DEFAULT '[]',
  criado_em    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(aluno_id, data)
);

-- ── QR CODE DE SAÍDA ──────────────────────────────────────────────────────────

CREATE TABLE autorizacoes_saida (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id         UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  aluno_id          UUID NOT NULL REFERENCES perfis(id),
  autorizador_id    UUID NOT NULL REFERENCES perfis(id), -- quem gerou
  -- QR payload
  token             TEXT UNIQUE NOT NULL,
  -- Dados do autorizador externo (outro responsável)
  autorizado_nome   TEXT,
  autorizado_cpf_hash TEXT,
  autorizado_grau   TEXT,
  -- Controle
  valido_ate        TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  usado             BOOLEAN DEFAULT false,
  usado_em          TIMESTAMPTZ,
  usado_por         UUID REFERENCES perfis(id), -- porteiro
  revogado          BOOLEAN DEFAULT false,
  revogado_em       TIMESTAMPTZ,
  criado_em         TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_qr_token ON autorizacoes_saida(token);
CREATE INDEX idx_qr_aluno ON autorizacoes_saida(aluno_id);

-- Responsáveis permanentes autorizados
CREATE TABLE responsaveis_autorizados (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id       UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  aluno_id        UUID NOT NULL REFERENCES perfis(id),
  nome            TEXT NOT NULL,
  cpf_hash        TEXT,
  grau_parentesco TEXT NOT NULL,
  telefone        TEXT,
  foto_url        TEXT,
  ativo           BOOLEAN DEFAULT true,
  criado_em       TIMESTAMPTZ DEFAULT NOW()
);

-- ── COMUNICADOS ───────────────────────────────────────────────────────────────

CREATE TABLE comunicados (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id    UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  autor_id     UUID NOT NULL REFERENCES perfis(id),
  titulo       TEXT NOT NULL,
  conteudo     TEXT NOT NULL,
  categoria    TEXT DEFAULT 'informativo',
  -- Segmentação
  segmento     TEXT, -- 'escola_toda' | 'fundamental_i' | 'fundamental_ii' | 'medio' | '6_ano' | turma_id
  turma_ids    UUID[], -- lista de turmas específicas
  -- Controle
  publicado    BOOLEAN DEFAULT false,
  publicado_em TIMESTAMPTZ,
  criado_em    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE comunicados_leituras (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  comunicado_id UUID NOT NULL REFERENCES comunicados(id) ON DELETE CASCADE,
  usuario_id    UUID NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  lida_em       TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(comunicado_id, usuario_id)
);

-- ── FICHA DE SAÚDE ────────────────────────────────────────────────────────────

CREATE TABLE fichas_saude (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id         UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  aluno_id          UUID NOT NULL REFERENCES perfis(id) UNIQUE,
  tipo_sanguineo    TEXT,
  alergias          TEXT[],
  medicamentos      JSONB DEFAULT '[]',
  plano_saude       TEXT,
  contato_emergencia JSONB DEFAULT '{}',
  observacoes       TEXT,
  atualizado_em     TIMESTAMPTZ DEFAULT NOW()
);

-- ── BIBLIOTECA ────────────────────────────────────────────────────────────────

CREATE TABLE livros (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  titulo    TEXT NOT NULL,
  autor     TEXT,
  isbn      TEXT,
  exemplares INTEGER DEFAULT 1,
  ativo     BOOLEAN DEFAULT true,
  criado_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE emprestimos (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id   UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  livro_id    UUID NOT NULL REFERENCES livros(id),
  usuario_id  UUID NOT NULL REFERENCES perfis(id),
  data_emp    DATE DEFAULT CURRENT_DATE,
  data_prev   DATE NOT NULL,
  data_dev    DATE,
  renovado    BOOLEAN DEFAULT false,
  criado_em   TIMESTAMPTZ DEFAULT NOW()
);

-- ── CANTINA / CRÉDITOS ────────────────────────────────────────────────────────

CREATE TABLE cantina_creditos (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id  UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  aluno_id   UUID NOT NULL REFERENCES perfis(id) UNIQUE,
  saldo      NUMERIC(10,2) DEFAULT 0,
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE cantina_transacoes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id  UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  aluno_id   UUID NOT NULL REFERENCES perfis(id),
  tipo       TEXT NOT NULL, -- 'credito' | 'debito'
  valor      NUMERIC(10,2) NOT NULL,
  descricao  TEXT,
  criado_em  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE cardapios (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  semana    DATE NOT NULL, -- segunda-feira da semana
  dias      JSONB NOT NULL, -- [{ dia, prato, vegetariano }]
  publicado BOOLEAN DEFAULT false,
  criado_em TIMESTAMPTZ DEFAULT NOW()
);

-- ── RAG — BASE DE CONHECIMENTO DA IA ─────────────────────────────────────────

CREATE TABLE ia_documentos (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_id   UUID NOT NULL REFERENCES escolas(id) ON DELETE CASCADE,
  canal_id    UUID REFERENCES canais(id) ON DELETE CASCADE,
  titulo      TEXT NOT NULL,
  conteudo    TEXT NOT NULL,
  embedding   vector(1536),
  metadata    JSONB DEFAULT '{}',
  ativo       BOOLEAN DEFAULT true,
  criado_em   TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_ia_docs_escola ON ia_documentos(escola_id);
CREATE INDEX idx_ia_docs_canal ON ia_documentos(canal_id);
CREATE INDEX idx_ia_embedding ON ia_documentos USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- ── STRIPE / ASSINATURAS ──────────────────────────────────────────────────────

CREATE TABLE stripe_eventos (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id  TEXT UNIQUE NOT NULL,
  tipo       TEXT NOT NULL,
  payload    JSONB NOT NULL,
  processado BOOLEAN DEFAULT false,
  criado_em  TIMESTAMPTZ DEFAULT NOW()
);

-- ── ROW LEVEL SECURITY ────────────────────────────────────────────────────────

-- Habilitar RLS em todas as tabelas
ALTER TABLE escolas               ENABLE ROW LEVEL SECURITY;
ALTER TABLE perfis                ENABLE ROW LEVEL SECURITY;
ALTER TABLE turmas                ENABLE ROW LEVEL SECURITY;
ALTER TABLE disciplinas           ENABLE ROW LEVEL SECURITY;
ALTER TABLE anos_letivos          ENABLE ROW LEVEL SECURITY;
ALTER TABLE vinculos_professor    ENABLE ROW LEVEL SECURITY;
ALTER TABLE vinculos_aluno        ENABLE ROW LEVEL SECURITY;
ALTER TABLE vinculos_responsavel  ENABLE ROW LEVEL SECURITY;
ALTER TABLE convites              ENABLE ROW LEVEL SECURITY;
ALTER TABLE canais                ENABLE ROW LEVEL SECURITY;
ALTER TABLE canal_participantes   ENABLE ROW LEVEL SECURITY;
ALTER TABLE mensagens             ENABLE ROW LEVEL SECURITY;
ALTER TABLE mensagens_leituras    ENABLE ROW LEVEL SECURITY;
ALTER TABLE atividades            ENABLE ROW LEVEL SECURITY;
ALTER TABLE entregas              ENABLE ROW LEVEL SECURITY;
ALTER TABLE chamadas              ENABLE ROW LEVEL SECURITY;
ALTER TABLE presencas             ENABLE ROW LEVEL SECURITY;
ALTER TABLE registros_aluno       ENABLE ROW LEVEL SECURITY;
ALTER TABLE anotacoes_professor   ENABLE ROW LEVEL SECURITY;
ALTER TABLE rotinas_diarias       ENABLE ROW LEVEL SECURITY;
ALTER TABLE autorizacoes_saida    ENABLE ROW LEVEL SECURITY;
ALTER TABLE responsaveis_autorizados ENABLE ROW LEVEL SECURITY;
ALTER TABLE comunicados           ENABLE ROW LEVEL SECURITY;
ALTER TABLE comunicados_leituras  ENABLE ROW LEVEL SECURITY;
ALTER TABLE fichas_saude          ENABLE ROW LEVEL SECURITY;
ALTER TABLE livros                ENABLE ROW LEVEL SECURITY;
ALTER TABLE emprestimos           ENABLE ROW LEVEL SECURITY;
ALTER TABLE cantina_creditos      ENABLE ROW LEVEL SECURITY;
ALTER TABLE cantina_transacoes    ENABLE ROW LEVEL SECURITY;
ALTER TABLE cardapios             ENABLE ROW LEVEL SECURITY;
ALTER TABLE ia_documentos         ENABLE ROW LEVEL SECURITY;

-- Função helper: retorna escola_id do usuário logado
CREATE OR REPLACE FUNCTION minha_escola_id()
RETURNS UUID AS $$
  SELECT escola_id FROM perfis WHERE id = auth.uid()
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Função helper: retorna perfil do usuário logado
CREATE OR REPLACE FUNCTION meu_perfil()
RETURNS perfil_usuario AS $$
  SELECT perfil FROM perfis WHERE id = auth.uid()
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Políticas: usuário vê dados da sua escola
CREATE POLICY "escola_propria" ON escolas
  FOR SELECT USING (id = minha_escola_id());

CREATE POLICY "perfis_escola" ON perfis
  FOR SELECT USING (escola_id = minha_escola_id());

CREATE POLICY "perfis_proprios" ON perfis
  FOR UPDATE USING (id = auth.uid());

CREATE POLICY "turmas_escola" ON turmas
  FOR ALL USING (escola_id = minha_escola_id());

CREATE POLICY "disciplinas_escola" ON disciplinas
  FOR ALL USING (escola_id = minha_escola_id());

CREATE POLICY "canais_participante" ON canais
  FOR SELECT USING (
    escola_id = minha_escola_id() AND (
      id IN (SELECT canal_id FROM canal_participantes WHERE usuario_id = auth.uid() AND ativo = true)
      OR meu_perfil() IN ('diretor', 'coordenador', 'secretaria')
    )
  );

CREATE POLICY "mensagens_canal_participante" ON mensagens
  FOR SELECT USING (
    escola_id = minha_escola_id() AND
    canal_id IN (SELECT canal_id FROM canal_participantes WHERE usuario_id = auth.uid() AND ativo = true)
  );

CREATE POLICY "mensagens_insert" ON mensagens
  FOR INSERT WITH CHECK (
    escola_id = minha_escola_id() AND
    canal_id IN (SELECT canal_id FROM canal_participantes WHERE usuario_id = auth.uid() AND ativo = true)
  );

-- Anotações: só o próprio professor vê
CREATE POLICY "anotacoes_proprio_prof" ON anotacoes_professor
  FOR ALL USING (professor_id = auth.uid());

-- Registros: aluno vê só os seus (exceto anotações particulares)
CREATE POLICY "registros_aluno_proprio" ON registros_aluno
  FOR SELECT USING (
    escola_id = minha_escola_id() AND (
      aluno_id = auth.uid() OR
      professor_id = auth.uid() OR
      meu_perfil() IN ('diretor', 'coordenador', 'secretaria')
    )
  );

CREATE POLICY "registros_professor_insert" ON registros_aluno
  FOR INSERT WITH CHECK (
    escola_id = minha_escola_id() AND
    professor_id = auth.uid()
  );

CREATE POLICY "convites_escola" ON convites
  FOR SELECT USING (escola_id = minha_escola_id());

CREATE POLICY "convites_admin" ON convites
  FOR INSERT WITH CHECK (
    escola_id = minha_escola_id() AND
    meu_perfil() IN ('diretor', 'secretaria', 'coordenador')
  );

-- ── TRIGGERS ──────────────────────────────────────────────────────────────────

-- Atualiza updated_at automaticamente
CREATE OR REPLACE FUNCTION set_atualizado_em()
RETURNS TRIGGER AS $$
BEGIN NEW.atualizado_em = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_perfis_upd BEFORE UPDATE ON perfis FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();
CREATE TRIGGER trg_canais_upd BEFORE UPDATE ON canais FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();
CREATE TRIGGER trg_mensagens_upd BEFORE UPDATE ON mensagens FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();
CREATE TRIGGER trg_atividades_upd BEFORE UPDATE ON atividades FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();
CREATE TRIGGER trg_registros_upd BEFORE UPDATE ON registros_aluno FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();

-- ── FUNÇÃO: BUSCA SEMÂNTICA RAG ───────────────────────────────────────────────

CREATE OR REPLACE FUNCTION buscar_documentos_similares(
  query_embedding vector(1536),
  canal_id_param  UUID,
  escola_id_param UUID,
  match_count     INT DEFAULT 5
)
RETURNS TABLE (
  id       UUID,
  titulo   TEXT,
  conteudo TEXT,
  score    FLOAT
)
LANGUAGE sql AS $$
  SELECT id, titulo, conteudo,
    1 - (embedding <=> query_embedding) AS score
  FROM ia_documentos
  WHERE canal_id = canal_id_param
    AND escola_id = escola_id_param
    AND ativo = true
  ORDER BY embedding <=> query_embedding
  LIMIT match_count;
$$;
