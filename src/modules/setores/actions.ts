'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { registrarSemConvite, reenviarConvite } from '@/modules/convites/actions'
import { SETOR_PARA_PERFIL, SETORES_PADRAO_CONFIG } from '@/lib/constants'
import { uploadFoto, aplicarDesligamento } from '@/modules/pessoas/helpers'
import type { PerfilUsuario } from '@/domain/types'

// ── Helper: escola do usuário logado ─────────────────────────────────────────
async function getEscolaId(userId: string): Promise<string | null> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('perfis')
    .select('escola_id')
    .eq('id', userId)
    .single()
  return data?.escola_id ?? null
}

// ── Garantir setores fixos da escola ──────────────────────────────────────────
// Cria (uma única vez) os setores padrão com autoCreate=true que ainda não
// existem — cobre escolas criadas antes de novos setores fixos entrarem no
// catálogo (Portaria, Biblioteca, Tesouraria, Cantina).
async function garantirSetoresFixos(escolaId: string, userId: string) {
  const admin = createAdminClient()

  const { data: existentes } = await admin
    .from('setores')
    .select('id, slug, icone')
    .eq('escola_id', escolaId)

  const slugs = new Set((existentes ?? []).map(s => s.slug))
  const faltantes = SETORES_PADRAO_CONFIG.filter(s => s.autoCreate && !slugs.has(s.slug))

  // Setores padrão existentes acompanham o ícone do catálogo
  for (const s of existentes ?? []) {
    const cfg = SETORES_PADRAO_CONFIG.find(c => c.slug === s.slug)
    if (cfg && s.icone !== cfg.icone) {
      await admin.from('setores').update({ icone: cfg.icone }).eq('id', s.id)
    }
  }

  for (const s of faltantes) {
    const { data: canal, error: canalErr } = await admin
      .from('canais')
      .insert({ escola_id: escolaId, tipo: 'grupo', setor: s.slug, nome: s.nome, criado_por: userId })
      .select('id')
      .single()

    if (canalErr) {
      console.error(`[garantirSetoresFixos] canal ${s.slug}:`, canalErr.message)
      continue
    }

    await admin.from('setores').insert({
      escola_id: escolaId,
      slug:      s.slug,
      nome:      s.nome,
      icone:     s.icone,
      canal_id:  canal.id,
      tipo:      'padrao',
    })
  }
}

// ── Listar setores com membros, convites e funções ────────────────────────────
export async function listarSetores() {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return []

  await garantirSetoresFixos(escolaId, user.id)

  const { data: setores, error: setoresErr } = await admin
    .from('setores')
    .select(`
      *,
      membros:setor_membros(
        id, papel, ativo, usuario_id, funcao_id,
        usuario:perfis(id, nome, avatar_url, perfil, email, ativo, status_registro, data_admissao, data_desligamento, telefone, cpf, data_nascimento)
      ),
      funcoes:setor_funcoes(id, nome, ativo)
    `)
    .eq('escola_id', escolaId)
    .order('nome')

  if (setoresErr) {
    console.error('[listarSetores] setores query failed:', JSON.stringify(setoresErr))
    return []
  }

  type ConviteSetor = { id: string; email: string; nome: string | null; status: string; expira_em: string; setor_id: string; enviado: boolean }
  let todosConvites: ConviteSetor[] = []

  const { data: convData, error: convErr } = await admin
    .from('convites')
    .select('id, email, nome, status, expira_em, setor_id, enviado')
    .eq('escola_id', escolaId)
    .neq('status', 'aceito')
    .not('setor_id', 'is', null)

  if (convErr) {
    const { data: fallback, error: fallErr } = await admin
      .from('convites')
      .select('id, email, nome, status, expira_em, setor_id')
      .eq('escola_id', escolaId)
      .neq('status', 'aceito')
      .not('setor_id', 'is', null)
    if (fallErr) console.error('[listarSetores] convites fallback failed:', fallErr.message)
    else todosConvites = (fallback ?? []).map(c => ({ ...c, enviado: true }))
  } else {
    todosConvites = (convData ?? []) as ConviteSetor[]
  }

  return (setores || []).map(s => {
    const membros = (s.membros as any[]) || []
    const emailsMembros = new Set(membros.map(m => m.usuario?.email).filter(Boolean))
    return {
      ...s,
      telefones: (s as any).telefones ?? [],
      emails:    (s as any).emails ?? [],
      membros,
      funcoes:   (s.funcoes as any[]) || [],
      // Convites cujo e-mail já virou membro (perfil pré-criado) não aparecem
      // em duplicidade — o membro é a linha única.
      convites:  todosConvites.filter(c => c.setor_id === s.id && !emailsMembros.has(c.email)),
    }
  })
}

// ── Convidar / reenviar convite de membro ─────────────────────────────────────
// Reaproveita o convite pendente do e-mail; cria um se não existir.
export async function convidarMembroSetorForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const usuarioId = fd.get('usuario_id') as string
  const setorId   = fd.get('setor_id')   as string
  if (!usuarioId) return { error: 'Usuário não informado' }

  const { data: membro } = await admin
    .from('perfis')
    .select('id, nome, email, telefone, cpf, data_nascimento, perfil, status_registro')
    .eq('id', usuarioId)
    .eq('escola_id', escolaId)
    .single()

  if (!membro) return { error: 'Colaborador não encontrado' }
  if (membro.status_registro === 'habilitado') {
    return { error: 'Este colaborador já está habilitado no app.' }
  }

  let { data: convite } = await admin
    .from('convites')
    .select('id')
    .eq('email', membro.email)
    .eq('escola_id', escolaId)
    .eq('status', 'pendente')
    .order('criado_em', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!convite) {
    const { data: novo, error } = await admin
      .from('convites')
      .insert({
        escola_id:       escolaId,
        email:           membro.email,
        perfil:          membro.perfil,
        nome:            membro.nome,
        telefone:        membro.telefone,
        cpf:             membro.cpf,
        data_nascimento: membro.data_nascimento,
        setor_id:        setorId || null,
        criado_por:      user.id,
        enviado:         false,
      })
      .select('id')
      .single()
    if (error) return { error: error.message }
    convite = novo
  }

  const result = await reenviarConvite(convite!.id)
  revalidatePath('/dashboard/setores')
  return result
}

// ── Perfis elegíveis para setor (exclui aluno/responsavel) ───────────────────
export async function listarPerfisDisponiveis() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return []

  const { data } = await supabase
    .from('perfis')
    .select('id, nome, avatar_url, perfil, email')
    .eq('escola_id', escolaId)
    .not('perfil', 'in', '("aluno","responsavel")')
    .eq('ativo', true)
    .order('nome')

  return data || []
}

// ── Adicionar membro a um setor ───────────────────────────────────────────────
export async function adicionarMembroSetor(setorId: string, usuarioId: string, funcaoId?: string) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const { data: setor } = await admin
    .from('setores')
    .select('id, canal_id')
    .eq('id', setorId)
    .eq('escola_id', escolaId)
    .single()

  if (!setor) return { error: 'Setor não encontrado' }

  const [r1, r2] = await Promise.all([
    admin.from('setor_membros').upsert(
      { setor_id: setorId, usuario_id: usuarioId, ativo: true, papel: 'membro', funcao_id: funcaoId ?? null },
      { onConflict: 'setor_id,usuario_id' }
    ),
    setor.canal_id
      ? admin.from('canal_participantes').upsert(
          { canal_id: setor.canal_id, usuario_id: usuarioId, ativo: true },
          { onConflict: 'canal_id,usuario_id' }
        )
      : Promise.resolve({ error: null }),
  ])
  if (r1.error) return { error: r1.error.message }
  if (r2?.error) return { error: r2.error.message }

  revalidatePath('/dashboard/setores')
  return { success: true }
}

export async function adicionarMembroSetorForm(fd: FormData) {
  const setorId   = fd.get('setor_id')   as string
  const usuarioId = fd.get('usuario_id') as string
  const funcaoId  = (fd.get('funcao_id') as string) || undefined
  if (!setorId || !usuarioId) return
  await adicionarMembroSetor(setorId, usuarioId, funcaoId)
}

// ── Remover membro (soft delete) ──────────────────────────────────────────────
export async function removerMembroSetor(setorId: string, usuarioId: string) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const { data: setor } = await admin
    .from('setores')
    .select('id, canal_id')
    .eq('id', setorId)
    .eq('escola_id', escolaId)
    .single()

  await Promise.all([
    admin.from('setor_membros')
      .update({ ativo: false })
      .eq('setor_id', setorId)
      .eq('usuario_id', usuarioId),
    setor?.canal_id
      ? admin.from('canal_participantes')
          .update({ ativo: false })
          .eq('canal_id', setor.canal_id)
          .eq('usuario_id', usuarioId)
      : Promise.resolve(),
  ])

  revalidatePath('/dashboard/setores')
  return { success: true }
}

export async function removerMembroSetorForm(fd: FormData) {
  const setorId   = fd.get('setor_id')   as string
  const usuarioId = fd.get('usuario_id') as string
  if (!setorId || !usuarioId) return
  await removerMembroSetor(setorId, usuarioId)
}

// ── Cadastrar pessoa em setor (via convite, sem enviar e-mail) ────────────────
export async function cadastrarParaSetor(formData: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const setorId = formData.get('setor_id') as string
  if (!setorId) return { error: 'Setor não informado' }

  const { data: setor } = await admin
    .from('setores')
    .select('id, slug, tipo')
    .eq('id', setorId)
    .eq('escola_id', escolaId)
    .single()

  if (!setor) return { error: 'Setor não encontrado' }

  const perfil = (SETOR_PARA_PERFIL[setor.slug] ?? (setor.tipo === 'personalizado' ? 'secretaria' : 'professor')) as PerfilUsuario
  const funcaoId = (formData.get('funcao_id') as string) || undefined
  const email = formData.get('email') as string

  const result = await registrarSemConvite({
    email,
    nome:            (formData.get('nome') as string) || undefined,
    telefone:        (formData.get('telefone') as string) || undefined,
    cpf:             (formData.get('cpf') as string) || undefined,
    data_nascimento: (formData.get('data_nascimento') as string) || undefined,
    data_admissao:   (formData.get('data_admissao') as string) || undefined,
    setor_id:        setorId,
    funcao_id:       funcaoId,
    perfil,
  })

  if (result && 'error' in result && result.error) return result

  // Perfil do colaborador foi pré-criado: vincula ao setor imediatamente e
  // aplica a foto, se enviada.
  const { data: perfilCriado } = await admin
    .from('perfis')
    .select('id')
    .eq('email', email)
    .eq('escola_id', escolaId)
    .maybeSingle()

  if (perfilCriado) {
    await admin.from('setor_membros').upsert(
      { setor_id: setorId, usuario_id: perfilCriado.id, ativo: true, papel: 'membro', funcao_id: funcaoId ?? null },
      { onConflict: 'setor_id,usuario_id' }
    )

    const foto = await uploadFoto(admin, formData.get('foto') as File | null, `perfis/${escolaId}`)
    if (foto?.url) {
      await admin.from('perfis').update({ avatar_url: foto.url }).eq('id', perfilCriado.id)
    }
  }

  revalidatePath('/dashboard/setores')
  return result
}

// ── Editar convite pendente ───────────────────────────────────────────────────
export async function editarConviteForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const conviteId      = fd.get('convite_id')      as string
  const nome           = (fd.get('nome')           as string) || null
  const email          = (fd.get('email')          as string) || null
  const telefone       = (fd.get('telefone')       as string) || null
  const cpf            = (fd.get('cpf')            as string) || null
  const dataNascimento = (fd.get('data_nascimento') as string) || null
  const funcaoId       = (fd.get('funcao_id')      as string) || null

  if (!conviteId) return { error: 'Convite não informado' }

  const updates: Record<string, unknown> = { nome, telefone, cpf, data_nascimento: dataNascimento, funcao_id: funcaoId }
  if (email) updates.email = email

  await admin
    .from('convites')
    .update(updates)
    .eq('id', conviteId)
    .eq('escola_id', escolaId)

  revalidatePath('/dashboard/setores')
  return { success: true }
}

// ── Editar perfil de membro ativo ─────────────────────────────────────────────
export async function editarMembroPerfilForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const usuarioId      = fd.get('usuario_id')       as string
  const setorId        = fd.get('setor_id')          as string
  const nome           = (fd.get('nome')            as string) || null
  const email          = ((fd.get('email')          as string) || '').trim() || null
  const telefone       = (fd.get('telefone')        as string) || null
  const cpf            = (fd.get('cpf')             as string) || null
  const dataNascimento = (fd.get('data_nascimento') as string) || null
  const papel          = (fd.get('papel')           as string) || null
  const funcaoId       = fd.has('funcao_id') ? ((fd.get('funcao_id') as string) || null) : undefined

  if (!usuarioId) return { error: 'Usuário não informado' }

  const { data: membro } = await admin
    .from('perfis')
    .select('id, escola_id, email, auth_user_id')
    .eq('id', usuarioId)
    .eq('escola_id', escolaId)
    .single()

  if (!membro) return { error: 'Colaborador não encontrado' }

  const updates: Record<string, unknown> = {}
  if (nome)           updates.nome            = nome
  if (telefone)       updates.telefone        = telefone
  if (cpf)            updates.cpf             = cpf
  if (dataNascimento) updates.data_nascimento = dataNascimento

  // Troca de e-mail = troca de login
  if (email && email !== membro.email) {
    const { error: authErr } = await admin.auth.admin.updateUserById(
      membro.auth_user_id ?? membro.id,
      { email, email_confirm: true } as any
    )
    if (authErr) return { error: `Erro ao alterar e-mail de login: ${authErr.message}` }

    updates.email = email

    // Convites pendentes acompanham o novo e-mail
    await admin
      .from('convites')
      .update({ email })
      .eq('email', membro.email)
      .eq('escola_id', escolaId)
      .eq('status', 'pendente')
  }

  // Admissão / desligamento (desligamento → status 'cancelado' + inativo)
  const deslUpdates = await aplicarDesligamento(admin, membro, fd)
  Object.assign(updates, deslUpdates)

  // Foto
  const foto = await uploadFoto(admin, fd.get('foto') as File | null, `perfis/${escolaId}`)
  if (foto?.error) return { error: foto.error }
  if (foto?.url) updates.avatar_url = foto.url

  if (Object.keys(updates).length > 0) {
    await admin
      .from('perfis')
      .update(updates)
      .eq('id', usuarioId)
      .eq('escola_id', escolaId)
  }

  if (setorId && (papel !== null || funcaoId !== undefined)) {
    const membroUpdate: Record<string, unknown> = {}
    if (papel !== null) membroUpdate.papel = papel
    if (funcaoId !== undefined) membroUpdate.funcao_id = funcaoId

    const { error: memErr } = await admin
      .from('setor_membros')
      .update(membroUpdate)
      .eq('setor_id', setorId)
      .eq('usuario_id', usuarioId)

    if (memErr) return { error: memErr.message }
  }

  revalidatePath('/dashboard/setores')
  return { success: true }
}

// ── Reativar membro ───────────────────────────────────────────────────────────
export async function ativarMembroSetorForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return

  const setorId   = fd.get('setor_id')   as string
  const usuarioId = fd.get('usuario_id') as string
  if (!setorId || !usuarioId) return

  const { data: setor } = await admin
    .from('setores')
    .select('id, canal_id')
    .eq('id', setorId)
    .eq('escola_id', escolaId)
    .single()
  if (!setor) return

  await admin
    .from('setor_membros')
    .update({ ativo: true })
    .eq('setor_id', setorId)
    .eq('usuario_id', usuarioId)

  if (setor.canal_id) {
    await admin.from('canal_participantes').upsert(
      { canal_id: setor.canal_id, usuario_id: usuarioId, ativo: true },
      { onConflict: 'canal_id,usuario_id' }
    )
  }

  revalidatePath('/dashboard/setores')
}

// ── Excluir membro (hard delete) ─────────────────────────────────────────────
async function excluirMembroSetor(setorId: string, usuarioId: string, escolaId: string) {
  const admin = createAdminClient()

  const { data: setor } = await admin
    .from('setores')
    .select('id')
    .eq('id', setorId)
    .eq('escola_id', escolaId)
    .single()
  if (!setor) return

  await admin
    .from('setor_membros')
    .delete()
    .eq('setor_id', setorId)
    .eq('usuario_id', usuarioId)

  revalidatePath('/dashboard/setores')
}

export async function excluirMembroSetorForm(fd: FormData) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return

  const setorId   = fd.get('setor_id')   as string
  const usuarioId = fd.get('usuario_id') as string
  if (!setorId || !usuarioId) return

  await excluirMembroSetor(setorId, usuarioId, escolaId)
}

// ── Alterar papel do membro ───────────────────────────────────────────────────
export async function alterarPapelMembroForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return

  const setorId   = fd.get('setor_id')   as string
  const usuarioId = fd.get('usuario_id') as string
  const papel     = fd.get('papel')      as string
  if (!setorId || !usuarioId || !papel) return

  const { data: setor } = await admin
    .from('setores')
    .select('id')
    .eq('id', setorId)
    .eq('escola_id', escolaId)
    .single()
  if (!setor) return

  await admin
    .from('setor_membros')
    .update({ papel })
    .eq('setor_id', setorId)
    .eq('usuario_id', usuarioId)

  revalidatePath('/dashboard/setores')
}

// ── Criar setor personalizado ─────────────────────────────────────────────────
export async function criarSetorPersonalizadoForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const nome = (fd.get('nome') as string)?.trim()
  const descricao = (fd.get('descricao') as string)?.trim() || undefined

  if (!nome) return { error: 'Nome é obrigatório' }

  // Gera slug a partir do nome
  const base = nome.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .substring(0, 40)
  const slug = `${base}_${Math.random().toString(36).slice(2, 6)}`

  const { data: canal, error: canalErr } = await admin
    .from('canais')
    .insert({ escola_id: escolaId, tipo: 'grupo', setor: 'grupo', nome, criado_por: user.id })
    .select('id')
    .single()

  if (canalErr) return { error: 'Erro ao criar canal do setor' }

  const { error: setorErr } = await admin
    .from('setores')
    .insert({ escola_id: escolaId, slug, nome, descricao, icone: 'ti-layout-sidebar', canal_id: canal.id, tipo: 'personalizado' })

  if (setorErr) {
    await admin.from('canais').delete().eq('id', canal.id)
    return { error: setorErr.message }
  }

  revalidatePath('/dashboard/setores')
  return { success: true }
}

// ── Adicionar setor padrão à escola ──────────────────────────────────────────
export async function adicionarSetorPadraoForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const slug = fd.get('slug') as string
  const config = SETORES_PADRAO_CONFIG.find(s => s.slug === slug)
  if (!config) return { error: 'Setor padrão não encontrado' }

  // Se já existe (mesmo que inativo), reativa
  const { data: existing } = await admin
    .from('setores')
    .select('id, ativo')
    .eq('escola_id', escolaId)
    .eq('slug', slug)
    .maybeSingle()

  if (existing) {
    if (!existing.ativo) {
      await admin.from('setores').update({ ativo: true }).eq('id', existing.id)
      revalidatePath('/dashboard/setores')
    }
    return { success: true }
  }

  const { data: canal, error: canalErr } = await admin
    .from('canais')
    .insert({ escola_id: escolaId, tipo: 'grupo', setor: slug, nome: config.nome, criado_por: user.id })
    .select('id')
    .single()

  if (canalErr) return { error: 'Erro ao criar canal' }

  await admin.from('setores').insert({
    escola_id: escolaId,
    slug:      config.slug,
    nome:      config.nome,
    icone:     config.icone,
    canal_id:  canal.id,
    tipo:      'padrao',
  })

  revalidatePath('/dashboard/setores')
  return { success: true }
}

// ── Editar dados do setor ─────────────────────────────────────────────────────
export async function editarSetorForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const setorId  = fd.get('setor_id')  as string
  const nome     = (fd.get('nome')     as string)?.trim() || null
  const descricao = (fd.get('descricao') as string)?.trim() || null
  const observacoes = (fd.get('observacoes') as string)?.trim() || null

  const { data: setor } = await admin
    .from('setores')
    .select('id, tipo')
    .eq('id', setorId)
    .eq('escola_id', escolaId)
    .single()

  if (!setor) return { error: 'Setor não encontrado' }

  const updates: Record<string, unknown> = { descricao, observacoes }
  if (setor.tipo === 'personalizado' && nome) updates.nome = nome

  await admin.from('setores').update(updates).eq('id', setorId)

  revalidatePath('/dashboard/setores')
  return { success: true }
}

// ── Ativar / desativar setor ──────────────────────────────────────────────────
export async function ativarDesativarSetorForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return

  const setorId = fd.get('setor_id') as string
  const ativo   = fd.get('ativo') === 'true'

  await admin
    .from('setores')
    .update({ ativo })
    .eq('id', setorId)
    .eq('escola_id', escolaId)

  revalidatePath('/dashboard/setores')
}

// ── Excluir setor personalizado ───────────────────────────────────────────────
export async function excluirSetorForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const setorId = fd.get('setor_id') as string

  const { data: setor } = await admin
    .from('setores')
    .select('id, tipo')
    .eq('id', setorId)
    .eq('escola_id', escolaId)
    .single()

  if (!setor) return { error: 'Setor não encontrado' }
  if (setor.tipo !== 'personalizado') return { error: 'Apenas setores personalizados podem ser excluídos' }

  await admin.from('setores').delete().eq('id', setorId)

  revalidatePath('/dashboard/setores')
  return { success: true }
}

// ── Contatos do setor (telefones e e-mails) ───────────────────────────────────
export async function adicionarContatoSetorForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return

  const setorId = fd.get('setor_id') as string
  const tipo    = fd.get('tipo') as string
  const valor   = (fd.get('valor') as string)?.trim()
  if (!valor) return

  const { data: setor } = await admin
    .from('setores')
    .select('telefones, emails')
    .eq('id', setorId)
    .eq('escola_id', escolaId)
    .single()

  if (!setor) return

  if (tipo === 'telefone') {
    const novos = [...((setor as any).telefones || []), valor]
    await admin.from('setores').update({ telefones: novos }).eq('id', setorId)
  } else if (tipo === 'email') {
    const novos = [...((setor as any).emails || []), valor]
    await admin.from('setores').update({ emails: novos }).eq('id', setorId)
  }

  revalidatePath('/dashboard/setores')
}

export async function removerContatoSetorForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return

  const setorId = fd.get('setor_id') as string
  const tipo    = fd.get('tipo') as string
  const valor   = fd.get('valor') as string

  const { data: setor } = await admin
    .from('setores')
    .select('telefones, emails')
    .eq('id', setorId)
    .eq('escola_id', escolaId)
    .single()

  if (!setor) return

  if (tipo === 'telefone') {
    await admin.from('setores').update({ telefones: ((setor as any).telefones || []).filter((t: string) => t !== valor) }).eq('id', setorId)
  } else if (tipo === 'email') {
    await admin.from('setores').update({ emails: ((setor as any).emails || []).filter((e: string) => e !== valor) }).eq('id', setorId)
  }

  revalidatePath('/dashboard/setores')
}

// ── Funções/cargos do setor ───────────────────────────────────────────────────
export async function criarFuncaoForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return

  const setorId = fd.get('setor_id') as string
  const nome    = (fd.get('nome') as string)?.trim()
  if (!nome) return

  const { data: setor } = await admin
    .from('setores')
    .select('id')
    .eq('id', setorId)
    .eq('escola_id', escolaId)
    .single()
  if (!setor) return

  await admin.from('setor_funcoes').insert({ setor_id: setorId, nome })

  revalidatePath('/dashboard/setores')
}

export async function excluirFuncaoForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return

  const funcaoId = fd.get('funcao_id') as string
  if (!funcaoId) return

  // Verifica propriedade via setor
  const { data: funcao } = await admin
    .from('setor_funcoes')
    .select('setor_id')
    .eq('id', funcaoId)
    .single()
  if (!funcao) return

  const { data: setor } = await admin
    .from('setores')
    .select('id')
    .eq('id', funcao.setor_id)
    .eq('escola_id', escolaId)
    .single()
  if (!setor) return

  await admin.from('setor_funcoes').delete().eq('id', funcaoId)

  revalidatePath('/dashboard/setores')
}

// ── Criação dos setores padrão — chamado por criarEscola() ────────────────────
const SETORES_AUTO = SETORES_PADRAO_CONFIG.filter(s => s.autoCreate)

export async function criarSetoresPadrao(escolaId: string, diretorId: string) {
  const admin = createAdminClient()

  for (const s of SETORES_AUTO) {
    const { data: canal, error: canalErr } = await admin
      .from('canais')
      .insert({ escola_id: escolaId, tipo: 'grupo', setor: s.slug, nome: s.nome, criado_por: diretorId })
      .select('id')
      .single()

    if (canalErr) {
      console.error(`[criarSetoresPadrao] canal ${s.slug}:`, canalErr.message)
      continue
    }

    const { data: setor, error: setorErr } = await admin
      .from('setores')
      .insert({ escola_id: escolaId, slug: s.slug, nome: s.nome, icone: s.icone, canal_id: canal.id, tipo: 'padrao' })
      .select('id')
      .single()

    if (setorErr) {
      console.error(`[criarSetoresPadrao] setor ${s.slug}:`, setorErr.message)
      continue
    }

    // Diretor entra na Diretoria como responsável
    if (s.slug === 'direcao') {
      await admin.from('setor_membros').insert({
        setor_id: setor.id, usuario_id: diretorId, papel: 'responsavel',
      })
      await admin.from('canal_participantes').insert({
        canal_id: canal.id, usuario_id: diretorId, papel: 'admin',
      })
    }
  }
}
