'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import type { CriarConviteDTO, PerfilUsuario } from '@/types'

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
  await enviarEmailConvite({
    email: data.email,
    token: convite.token,
    perfil: data.perfil,
    nome: data.nome,
    escolaNome: escola?.nome || 'Escola',
  })

  revalidatePath('/dashboard/usuarios')
  return { success: true, convite }
}

// ── Enviar email de convite ───────────────────────────────────────────────────
async function enviarEmailConvite(params: {
  email: string
  token: string
  perfil: PerfilUsuario
  nome?: string
  escolaNome: string
}) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  const link = `${appUrl}/convite/${params.token}`

  const labelPerfil: Record<PerfilUsuario, string> = {
    diretor: 'Diretor(a)',
    coordenador: 'Coordenador(a) Pedagógico(a)',
    professor: 'Professor(a)',
    secretaria: 'Secretaria',
    biblioteca: 'Bibliotecário(a)',
    cantina: 'Cantina',
    porteiro: 'Porteiro(a)',
    aluno: 'Aluno(a)',
    responsavel: 'Responsável',
  }

  // Usar Supabase Admin para enviar email customizado
  const admin = createAdminClient()
  
  // Invocar edge function de envio de email
  await admin.functions.invoke('enviar-convite', {
    body: {
      to: params.email,
      nome: params.nome,
      escolaNome: params.escolaNome,
      perfil: labelPerfil[params.perfil],
      link,
      expiraDias: 7,
    },
  })
}

// ── Reenviar convite ──────────────────────────────────────────────────────────
export async function reenviarConvite(conviteId: string) {
  const admin = createAdminClient()

  const { data: convite, error } = await admin
    .from('convites')
    .select('*, escola:escolas(nome)')
    .eq('id', conviteId)
    .single()

  if (error || !convite) return { error: 'Convite não encontrado' }

  // Renovar expiração
  await admin.from('convites').update({
    expira_em: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  }).eq('id', conviteId)

  await enviarEmailConvite({
    email: convite.email,
    token: convite.token,
    perfil: convite.perfil,
    nome: convite.nome,
    escolaNome: convite.escola?.nome || 'Escola',
  })

  revalidatePath('/dashboard/usuarios')
  return { success: true }
}

// ── Cancelar convite ──────────────────────────────────────────────────────────
export async function cancelarConvite(conviteId: string) {
  const admin = createAdminClient()
  await admin.from('convites').update({ status: 'cancelado' }).eq('id', conviteId)
  revalidatePath('/dashboard/usuarios')
  return { success: true }
}

// ── Buscar convite pelo token (público) ───────────────────────────────────────
export async function buscarConvitePorToken(token: string) {
  const admin = createAdminClient()

  const { data, error } = await admin
    .from('convites')
    .select('*, escola:escolas(nome, logo_url), turma:turmas(nome, serie)')
    .eq('token', token)
    .single()

  if (error) return null
  if (data.status !== 'pendente') return { ...data, invalido: true }
  if (new Date(data.expira_em) < new Date()) return { ...data, expirado: true }

  return data
}
