-- ─────────────────────────────────────────────────────────────────────────────
-- 013_chat_fundacao.sql
-- Corrige blockers do módulo de chat e adiciona suporte a documentos
-- e canais de transmissão de setores.
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. RLS: canal_participantes_leitura ───────────────────────────────────────
-- Sem essa policy, as queries de canais e a sub-query do mensagens_insert
-- retornam vazio para qualquer usuário autenticado (RLS enabled + sem policy = 0 rows).
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'canal_participantes'
      AND policyname = 'canal_participantes_leitura'
  ) THEN
    CREATE POLICY "canal_participantes_leitura" ON canal_participantes
      FOR SELECT USING (
        usuario_id = auth.uid()
        OR (
          meu_perfil() IN ('diretor', 'coordenador', 'secretaria')
          AND canal_id IN (SELECT id FROM canais WHERE escola_id = minha_escola_id())
        )
      );
  END IF;
END $$;

-- ── 2. Corrige mensagens_insert: transmissão é somente leitura para membros ───
-- A policy original permitia qualquer participante inserir em qualquer canal.
-- A nova versão exige papel='admin' em canais de transmissão.
DROP POLICY IF EXISTS "mensagens_insert" ON mensagens;
CREATE POLICY "mensagens_insert" ON mensagens
  FOR INSERT WITH CHECK (
    escola_id = minha_escola_id()
    AND canal_id IN (
      SELECT cp.canal_id
      FROM canal_participantes cp
      JOIN canais c ON c.id = cp.canal_id
      WHERE cp.usuario_id = auth.uid()
        AND cp.ativo = true
        AND (
          c.tipo != 'transmissao'
          OR cp.papel = 'admin'
        )
    )
  );

-- ── 3. Função: buscar canal individual entre dois usuários ────────────────────
CREATE OR REPLACE FUNCTION buscar_canal_individual(usuario_a UUID, usuario_b UUID)
RETURNS TABLE(canal_id UUID)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT cp1.canal_id
  FROM canal_participantes cp1
  JOIN canal_participantes cp2 ON cp1.canal_id = cp2.canal_id
  JOIN canais c ON c.id = cp1.canal_id
  WHERE cp1.usuario_id = usuario_a
    AND cp2.usuario_id = usuario_b
    AND c.tipo = 'individual'
    AND cp1.ativo = true
    AND cp2.ativo = true
  LIMIT 1;
$$;

-- ── 4. Novo valor no enum tipo_mensagem: 'documento' ─────────────────────────
-- Mensagens de documento carregam metadados (categoria, assunto, observação)
-- no campo payload.documento e o arquivo em payload.documento.url ou em anexos[].
ALTER TYPE tipo_mensagem ADD VALUE IF NOT EXISTS 'documento';

-- ── 5. Realtime nas tabelas de chat ──────────────────────────────────────────
-- Sem isso, supabase.channel().on('postgres_changes') nunca dispara.
DO $$ BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE mensagens;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE canal_participantes;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

-- ── 6. Índice para lookup de canais de transmissão de setores ─────────────────
-- Usado por garantirCanalTransmissaoSetor() para reutilizar canal existente.
CREATE INDEX IF NOT EXISTS idx_canais_transmissao_setor
  ON canais(escola_id, setor, tipo, turma_id);
