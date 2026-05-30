'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/shared/supabase/server'
import type { CriarConviteDTO, PerfilUsuario } from '@/shared/types'

// ── Criar e enviar convite ────────────────────────────────────────────────────
export async function criarConvite(data: CriarConviteDTO) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: perfil } = await admin
    .from('perfis')
    .select('escola_id, perfil')
    .eq('id', user.id)
    .single()

  if (!perfil) return { error: 'Perfil não encontrado' }

  // Verificar se já existe convite pendente para este email
  const { data: conviteExistente } = await admin
    .from('convites')
    .select('id, status')
    .eq('escola_id', perfil.escola_id)
    .eq('email', data.email)
    .eq('status', 'pendente')
    .single()

  if (conviteExistente) {
    return { error: 'Já existe um convite pendente para este e-mail.' }
  }

  // Criar convite
  const { data: convite, error } = await admin
    .from('convites')
    .insert({
      escola_id: perfil.escola_id,
      email: data.email,
      perfil: data.perfil,
      nome: data.nome,
      turma_id: data.turma_id,
      aluno_id: data.aluno_id,
      criado_por: user.id,
    })
    .select()
    .single()

  if (error) return { error: error.message }

  // Buscar dados da escola para o email
  const { data: escola } = await admin
    .from('escolas')
    .select('nome')
    .eq('id', perfil.escola_id)
    .single()

  // Enviar email via Supabase Auth (convite customizado)
}
