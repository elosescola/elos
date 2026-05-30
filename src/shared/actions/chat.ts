'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/shared/supabase/server'
import type { EnviarMensagemDTO, CriarAtividadeDTO } from '@/shared/types'

// ── Listar canais do usuário ───────────────────────────────────────────────────
export async function listarMeusCanais() {
  const supabase = createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data } = await supabase
    .from('canal_participantes')
    .select(`
      canal_id,
      canal:canais (
        id, tipo, setor, nome, descricao, ia_ativa,
        turma:turmas(nome, serie),
        disciplina:disciplinas(nome)
      )
    `)
    .eq('usuario_id', user.id)
    .eq('ativo', true)

  if (!data) return []

  // Para cada canal, buscar última mensagem e count não lidas
  const canaisComMeta = await Promise.all(
    data.map(async ({ canal }) => {
      if (!canal) return null

      const [{ data: msgs }, { count }] = await Promise.all([
        supabase
          .from('mensagens')
          .select('conteudo, tipo, criado_em, autor_tipo')
          .eq('canal_id', canal.id)
          .eq('deletada', false)
          .order('criado_em', { ascending: false })
          .limit(1),
        supabase
          .from('mensagens')
          .select('*', { count: 'exact', head: true })
          .eq('canal_id', canal.id)
          .eq('deletada', false)
          .not('id', 'in', supabase
            .from('mensagens_leituras')
            .select('mensagem_id')
            .eq('usuario_id', user.id)
          ),
      ])

      return {
        ...canal,
        ultima_mensagem: msgs?.[0] || null,
        nao_lidas: count || 0,
      }
    })
  )

  return canaisComMeta
}
