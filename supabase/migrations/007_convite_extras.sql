-- Campos extras para convites originados de setores e dados pessoais pré-cadastro
ALTER TABLE convites
  ADD COLUMN IF NOT EXISTS setor_id       UUID REFERENCES setores(id),
  ADD COLUMN IF NOT EXISTS telefone       TEXT,
  ADD COLUMN IF NOT EXISTS cpf            TEXT,
  ADD COLUMN IF NOT EXISTS data_nascimento DATE;

-- Dados pessoais no perfil (preenchidos via finalizarCadastro)
ALTER TABLE perfis
  ADD COLUMN IF NOT EXISTS cpf            TEXT,
  ADD COLUMN IF NOT EXISTS data_nascimento DATE;

CREATE INDEX IF NOT EXISTS idx_convites_setor
  ON convites(setor_id) WHERE setor_id IS NOT NULL;
