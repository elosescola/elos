-- ── Índices para as queries do chat ──────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_canal_participantes_usuario_ativo
  ON canal_participantes (usuario_id, ativo);

CREATE INDEX IF NOT EXISTS idx_mensagens_canal_criado
  ON mensagens (canal_id, criado_em DESC)
  WHERE deletada = false;

CREATE INDEX IF NOT EXISTS idx_mensagens_leituras_msg_usuario
  ON mensagens_leituras (mensagem_id, usuario_id);

-- ── perfil_criado em convites ─────────────────────────────────────────────────
-- Permite que o sync em listarContatosPossiveis seja incremental: só processa
-- convites que ainda não tiveram perfil pré-criado, evitando carregar todos
-- os perfis da escola a cada abertura do modal "Nova conversa".
ALTER TABLE convites ADD COLUMN IF NOT EXISTS perfil_criado boolean DEFAULT false;

-- Marca como já sincronizados os convites aceitos ou que já possuem perfil.
UPDATE convites c
SET perfil_criado = true
WHERE status = 'aceito'
   OR EXISTS (
     SELECT 1 FROM perfis p
     WHERE p.email = c.email
       AND p.escola_id = c.escola_id
   );

-- ── listar_canais_usuario ─────────────────────────────────────────────────────
-- Substitui o padrão N×2 de listarMeusCanais() por uma única chamada ao banco.
-- Para um professor com 120 canais: 240 queries → 1.
--
-- Implementação:
--   meus_canais      → todos os canal_ids do usuário
--   ultima_msg       → DISTINCT ON para pegar 1 linha por canal (a mais recente)
--   contagem_nao_lidas → LEFT JOIN com mensagens_leituras, conta as não lidas
--   JOIN final       → une canais + turmas + disciplinas + meta
CREATE OR REPLACE FUNCTION listar_canais_usuario(p_usuario_id uuid)
RETURNS TABLE (
  id                    uuid,
  tipo                  text,
  setor                 text,
  nome                  text,
  descricao             text,
  ia_ativa              boolean,
  turma_id              uuid,
  disciplina_id         uuid,
  turma_nome            text,
  turma_serie           text,
  disciplina_nome       text,
  ultima_msg_conteudo   text,
  ultima_msg_tipo       text,
  ultima_msg_criado_em  timestamptz,
  ultima_msg_autor_tipo text,
  nao_lidas             bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH meus_canais AS (
    SELECT canal_id
    FROM canal_participantes
    WHERE usuario_id = p_usuario_id
      AND ativo = true
  ),
  ultima_msg AS (
    SELECT DISTINCT ON (canal_id)
      canal_id,
      conteudo,
      tipo,
      criado_em,
      autor_tipo
    FROM mensagens
    WHERE canal_id IN (SELECT canal_id FROM meus_canais)
      AND deletada = false
    ORDER BY canal_id, criado_em DESC
  ),
  contagem_nao_lidas AS (
    SELECT m.canal_id, COUNT(*) AS count
    FROM mensagens m
    LEFT JOIN mensagens_leituras ml
      ON ml.mensagem_id = m.id AND ml.usuario_id = p_usuario_id
    WHERE m.canal_id IN (SELECT canal_id FROM meus_canais)
      AND m.deletada = false
      AND ml.mensagem_id IS NULL
    GROUP BY m.canal_id
  )
  SELECT
    c.id,
    c.tipo,
    c.setor,
    c.nome,
    c.descricao,
    c.ia_ativa,
    c.turma_id,
    c.disciplina_id,
    t.nome     AS turma_nome,
    t.serie    AS turma_serie,
    d.nome     AS disciplina_nome,
    um.conteudo    AS ultima_msg_conteudo,
    um.tipo        AS ultima_msg_tipo,
    um.criado_em   AS ultima_msg_criado_em,
    um.autor_tipo  AS ultima_msg_autor_tipo,
    COALESCE(nl.count, 0) AS nao_lidas
  FROM canais c
  JOIN meus_canais mc      ON mc.canal_id = c.id
  LEFT JOIN turmas t       ON t.id = c.turma_id
  LEFT JOIN disciplinas d  ON d.id = c.disciplina_id
  LEFT JOIN ultima_msg um  ON um.canal_id = c.id
  LEFT JOIN contagem_nao_lidas nl ON nl.canal_id = c.id
$$;

GRANT EXECUTE ON FUNCTION listar_canais_usuario(uuid) TO authenticated, anon;
