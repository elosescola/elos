'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import type { CriarConviteDTO, PerfilUsuario } from '@/domain/types'

// ── Helper: criar auth user + perfil para um convite pendente ─────────────────
// Chamado tanto ao criar o convite quanto ao sincronizar convites antigos.
// Idempotente: verifica se o perfil já existe antes de criar.
export async function criarPerfilDeConvite(params: {
  email: string
  nome?: string | null
  perfil: string
  telefone?: string | null
  cpf?: string | null
  data_nascimento?: string | null
  data_admissao?: string | null
  turnos_disponibilidade?: string[] | null
  segmentos_atuacao?: string[] | null
  observacoes?: string | null
  escola_id: string
  // 'registrado' = cadastro sem convite enviado; 'convidado' = convite enviado
  status_registro?: 'registrado' | 'convidado'
}) {
  const admin = createAdminClient()

  // Idempotência: pula se já existe perfil para este email nesta escola
  const { data: existing } = await admin
    .from('perfis')
    .select('id')
    .eq('email', params.email)
    .eq('escola_id', params.escola_id)
    .maybeSingle()
  if (existing) return

  // Criar usuário auth sem senha (não consegue logar até aceitar o convite)
  const { data: authData, error: authErr } = await admin.auth.admin.createUser({
    email: params.email,
    email_confirm: true,
    user_metadata: { nome: params.nome },
  })

  // Se o e-mail já existe em auth (outra escola ou conta anterior), pula
  if (authErr || !authData?.user) return

  const userId = authData.user.id

  // Situação (ativo) e status do registro são independentes: a pessoa nasce
  // ativa na escola; o status_registro rastreia o ciclo do convite/login.
  const perfilPayload: Record<string, unknown> = {
    id:              userId,
    auth_user_id:    userId,
    escola_id:       params.escola_id,
    nome:            params.nome || '',
    email:           params.email,
    telefone:        params.telefone ?? null,
    cpf:             params.cpf ?? null,
    data_nascimento: params.data_nascimento ?? null,
    data_admissao:   params.data_admissao ?? null,
    perfil:          params.perfil,
    ativo:           true,
    status_registro: params.status_registro ?? 'registrado',
    turnos_disponibilidade: params.turnos_disponibilidade ?? [],
    segmentos_atuacao: params.segmentos_atuacao ?? [],
    observacoes: params.observacoes ?? null,
  }

  const { error: perfilErr } = await admin.from('perfis').insert(perfilPayload)

  if (perfilErr) {
    await admin.auth.admin.deleteUser(userId)
    return
  }

  // Marca o convite como sincronizado para que o sync em listarContatosPossiveis
  // não processe este convite novamente (migration 018).
  await admin
    .from('convites')
    .update({ perfil_criado: true })
    .eq('email', params.email)
    .eq('escola_id', params.escola_id)
    .eq('status', 'pendente')
}

// ── Registrar sem enviar e-mail ───────────────────────────────────────────────
// Salva os dados no banco mas NÃO envia o e-mail. O convite fica com
// enviado=false e pode ser "convidado" depois via reenviarConvite().
export async function registrarSemConvite(data: CriarConviteDTO) {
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

  // Não permitir duplicata de registro pendente para o mesmo e-mail
  const { data: existente } = await admin
    .from('convites')
    .select('id, status, enviado')
    .eq('escola_id', perfil.escola_id)
    .eq('email', data.email)
    .neq('status', 'aceito')
    .neq('status', 'cancelado')
    .maybeSingle()

  if (existente) {
    return { error: 'Já existe um registro pendente para este e-mail.' }
  }

  const convitePayload: Record<string, unknown> = {
    escola_id:        perfil.escola_id,
    email:            data.email,
    perfil:           data.perfil,
    nome:             data.nome,
    telefone:         data.telefone ?? null,
    cpf:              data.cpf ?? null,
    data_nascimento:  data.data_nascimento ?? null,
    setor_id:         data.setor_id ?? null,
    funcao_id:        data.funcao_id ?? null,
    turma_id:         data.turma_id ?? null,
    aluno_id:         data.aluno_id ?? null,
    disciplinas_ids:  data.disciplinas_ids ?? [],
    criado_por:       user.id,
    enviado:          false,
    turnos_disponibilidade: data.turnos_disponibilidade ?? [],
    segmentos_atuacao: data.segmentos_atuacao ?? [],
    observacoes:      data.observacoes ?? null,
  }

  const { error } = await admin
    .from('convites')
    .insert(convitePayload)

  if (error) return { error: error.message }

  // Pré-criar perfil para que a pessoa apareça no sistema imediatamente,
  // independentemente de ter aceitado o convite.
  await criarPerfilDeConvite({
    email:                   data.email,
    nome:                    data.nome,
    perfil:                  data.perfil,
    telefone:                data.telefone,
    cpf:                     data.cpf,
    data_nascimento:         data.data_nascimento,
    data_admissao:           data.data_admissao,
    turnos_disponibilidade: data.turnos_disponibilidade,
    segmentos_atuacao:       data.segmentos_atuacao,
    observacoes:             data.observacoes,
    escola_id:               perfil.escola_id,
    status_registro:         'registrado',
  })

  revalidatePath('/dashboard/usuarios')
  revalidatePath('/dashboard/setores')
  revalidatePath('/dashboard/professores')
  return { success: true }
}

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
  const convitePayload: Record<string, unknown> = {
    escola_id:       perfil.escola_id,
    email:           data.email,
    perfil:          data.perfil,
    nome:            data.nome,
    telefone:        data.telefone ?? null,
    cpf:             data.cpf ?? null,
    data_nascimento: data.data_nascimento ?? null,
    setor_id:        data.setor_id ?? null,
    turma_id:        data.turma_id ?? null,
    aluno_id:        data.aluno_id ?? null,
    criado_por:      user.id,
    turnos_disponibilidade: data.turnos_disponibilidade ?? [],
    segmentos_atuacao: data.segmentos_atuacao ?? [],
    observacoes:      data.observacoes ?? null,
  }

  const { data: convite, error } = await admin
    .from('convites')
    .insert(convitePayload)
    .select()
    .single()

  if (error) return { error: error.message }

  // Pré-criar perfil para que a pessoa apareça no sistema imediatamente.
  await criarPerfilDeConvite({
    email:                   data.email,
    nome:                    data.nome,
    perfil:                  data.perfil,
    telefone:                data.telefone,
    cpf:                     data.cpf,
    data_nascimento:         data.data_nascimento,
    data_admissao:           data.data_admissao,
    turnos_disponibilidade: data.turnos_disponibilidade,
    segmentos_atuacao:       data.segmentos_atuacao,
    observacoes:             data.observacoes,
    escola_id:               perfil.escola_id,
    status_registro:         'convidado',
  })

  // Perfil pré-existente (fluxo "registrar sem convite"): agora está convidado
  await admin
    .from('perfis')
    .update({ status_registro: 'convidado' })
    .eq('email', data.email)
    .eq('escola_id', perfil.escola_id)
    .in('status_registro', ['registrado'])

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
  revalidatePath('/dashboard/setores')
  revalidatePath('/dashboard/professores')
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
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: meuPerfil } = await admin
    .from('perfis').select('escola_id').eq('id', user.id).single()
  if (!meuPerfil) return { error: 'Perfil não encontrado' }

  const { data: convite, error } = await admin
    .from('convites')
    .select('*, escola:escolas(nome)')
    .eq('id', conviteId)
    .eq('escola_id', meuPerfil.escola_id)
    .single()

  if (error || !convite) return { error: 'Convite não encontrado' }

  // Renovar expiração e marcar como enviado
  await admin.from('convites').update({
    expira_em: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    enviado:   true,
  }).eq('id', conviteId)

  // Status do registro: registrado → convidado (não regride habilitado/cancelado)
  await admin
    .from('perfis')
    .update({ status_registro: 'convidado' })
    .eq('email', convite.email)
    .eq('escola_id', meuPerfil.escola_id)
    .eq('status_registro', 'registrado')

  await enviarEmailConvite({
    email: convite.email,
    token: convite.token,
    perfil: convite.perfil,
    nome: convite.nome,
    escolaNome: convite.escola?.nome || 'Escola',
  })

  revalidatePath('/dashboard/usuarios')
  revalidatePath('/dashboard/setores')
  revalidatePath('/dashboard/professores')
  return { success: true }
}

// ── Cancelar convite ──────────────────────────────────────────────────────────
export async function cancelarConvite(conviteId: string) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: meuPerfil } = await admin
    .from('perfis').select('escola_id').eq('id', user.id).single()
  if (!meuPerfil) return { error: 'Perfil não encontrado' }

  await admin
    .from('convites')
    .update({ status: 'cancelado' })
    .eq('id', conviteId)
    .eq('escola_id', meuPerfil.escola_id)

  revalidatePath('/dashboard/usuarios')
  revalidatePath('/dashboard/setores')
  return { success: true }
}

// ── Excluir convite permanentemente ──────────────────────────────────────────
export async function excluirConvitePermanente(conviteId: string) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: meuPerfil } = await admin
    .from('perfis').select('escola_id').eq('id', user.id).single()
  if (!meuPerfil) return { error: 'Perfil não encontrado' }

  await admin
    .from('convites')
    .delete()
    .eq('id', conviteId)
    .eq('escola_id', meuPerfil.escola_id)
    .neq('status', 'aceito')

  revalidatePath('/dashboard/usuarios')
  revalidatePath('/dashboard/setores')
  revalidatePath('/dashboard/professores')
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
