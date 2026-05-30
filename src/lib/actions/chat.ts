'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import type { EnviarMensagemDTO, CriarAtividadeDTO } from '@/types'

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

  return canaisComMeta.filter(Boolean)
}

// ── Buscar mensagens de um canal ──────────────────────────────────────────────
export async function buscarMensagens(canalId: string, pagina = 0) {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('mensagens')
    .select(`
      *,
      autor:perfis(nome, avatar_url, perfil)
    `)
    .eq('canal_id', canalId)
    .eq('deletada', false)
    .order('criado_em', { ascending: true })
    .range(pagina * 50, (pagina + 1) * 50 - 1)

  if (error) return []

  // Marcar como lida
  const { data: { user } } = await supabase.auth.getUser()
  if (user && data.length > 0) {
    const ids = data.map(m => m.id)
    await supabase.from('mensagens_leituras').upsert(
      ids.map(id => ({ mensagem_id: id, usuario_id: user.id })),
      { onConflict: 'mensagem_id,usuario_id' }
    )
  }

  return data
}

// ── Enviar mensagem ────────────────────────────────────────────────────────────
export async function enviarMensagem(dto: EnviarMensagemDTO) {
  const supabase = createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: perfil } = await supabase
    .from('perfis').select('escola_id').eq('id', user.id).single()

  if (!perfil) return { error: 'Perfil não encontrado' }

  const { data, error } = await supabase.from('mensagens').insert({
    canal_id: dto.canal_id,
    escola_id: perfil.escola_id,
    autor_id: user.id,
    autor_tipo: 'humano',
    tipo: dto.tipo,
    conteudo: dto.conteudo,
    payload: dto.payload || {},
    destinatario: dto.destinatario || 'ambos',
    anexos: dto.anexos || [],
    resposta_para: dto.resposta_para,
  }).select().single()

  if (error) return { error: error.message }

  // Se a mensagem foi enviada em canal com IA ativa, processar resposta da IA
  const { data: canal } = await supabase
    .from('canais').select('ia_ativa').eq('id', dto.canal_id).single()

  if (canal?.ia_ativa && dto.tipo === 'texto' && dto.conteudo) {
    // Invocar edge function da IA de forma assíncrona
    const admin = createAdminClient()
    admin.functions.invoke('resposta-ia', {
      body: {
        mensagem: dto.conteudo,
        canal_id: dto.canal_id,
        escola_id: perfil.escola_id,
        autor_id: user.id,
      },
    }).catch(console.error)
  }

  revalidatePath(`/dashboard/chat/${dto.canal_id}`)
  return { success: true, mensagem: data }
}

// ── Publicar atividade via lista de transmissão ───────────────────────────────
export async function publicarAtividade(dto: CriarAtividadeDTO & { destinatario: 'aluno' | 'responsavel' | 'ambos' }) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: perfil } = await supabase
    .from('perfis').select('escola_id').eq('id', user.id).single()
  if (!perfil) return { error: 'Perfil não encontrado' }

  // Criar a atividade
  const { data: atividade, error: atvErr } = await admin
    .from('atividades')
    .insert({
      escola_id: perfil.escola_id,
      canal_id: dto.canal_id,
      professor_id: user.id,
      turma_id: dto.turma_id,
      disciplina_id: dto.disciplina_id,
      categoria: dto.categoria,
      titulo: dto.titulo,
      descricao: dto.descricao,
      data_evento: dto.data_evento,
      anexos: dto.anexos || [],
    })
    .select()
    .single()

  if (atvErr) return { error: atvErr.message }

  // Criar entregas para todos os alunos da turma
  const { data: vinculos } = await admin
    .from('vinculos_aluno')
    .select('aluno_id')
    .eq('turma_id', dto.turma_id)
    .eq('ativo', true)

  if (vinculos && vinculos.length > 0 && dto.categoria !== 'material') {
    await admin.from('entregas').insert(
      vinculos.map(v => ({
        atividade_id: atividade.id,
        aluno_id: v.aluno_id,
        status: 'pendente',
      }))
    )
  }

  // Enviar mensagem no canal de transmissão
  await admin.from('mensagens').insert({
    canal_id: dto.canal_id,
    escola_id: perfil.escola_id,
    autor_id: user.id,
    autor_tipo: 'humano',
    tipo: 'atividade',
    payload: {
      atividade: {
        id: atividade.id,
        categoria: dto.categoria,
        titulo: dto.titulo,
        disciplina: dto.disciplina_id,
        data_envio: new Date().toISOString().split('T')[0],
        data_evento: dto.data_evento,
        descricao: dto.descricao,
      },
    },
    destinatario: dto.destinatario,
    anexos: dto.anexos || [],
  })

  revalidatePath('/dashboard/chat')
  return { success: true, atividade }
}

// ── Criar canal individual (professor ↔ aluno, etc.) ─────────────────────────
export async function criarCanalIndividual(
  outroUsuarioId: string,
  setor: string
) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: perfil } = await supabase
    .from('perfis').select('escola_id').eq('id', user.id).single()
  if (!perfil) return { error: 'Perfil não encontrado' }

  const { data: outro } = await admin
    .from('perfis').select('nome').eq('id', outroUsuarioId).single()

  // Verificar se canal já existe entre os dois
  const { data: existente } = await admin.rpc('buscar_canal_individual', {
    usuario_a: user.id,
    usuario_b: outroUsuarioId,
  })

  if (existente?.[0]) return { canal_id: existente[0].canal_id }

  // Criar novo canal
  const { data: canal, error } = await admin.from('canais').insert({
    escola_id: perfil.escola_id,
    tipo: 'individual',
    setor: setor || 'geral',
    nome: outro?.nome || 'Conversa',
    criado_por: user.id,
  }).select().single()

  if (error) return { error: error.message }

  // Adicionar os dois como participantes
  await admin.from('canal_participantes').insert([
    { canal_id: canal.id, usuario_id: user.id },
    { canal_id: canal.id, usuario_id: outroUsuarioId },
  ])

  return { canal_id: canal.id }
}
