'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { normalizarCpf, validarCpf } from '@/lib/masks'
import { registrarSemConvite, reenviarConvite } from '@/modules/convites/actions'
import { uploadFoto, aplicarDesligamento } from '@/modules/pessoas/helpers'

const REVALIDATE = () => revalidatePath('/dashboard/professores')

async function getEscolaId(userId: string): Promise<string | null> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('perfis')
    .select('escola_id')
    .eq('id', userId)
    .single()
  return data?.escola_id ?? null
}

// ── Listar professores (lista unificada) ──────────────────────────────────────
// Cada professor tem um perfil (pré-criado no registro). Convites pendentes cujo
// e-mail não tem perfil (ex.: e-mail já usado em outra escola) entram como
// entradas avulsas. O convite pendente do próprio perfil é anexado à entrada
// para permitir Convidar/Reenviar.

export async function listarProfessores() {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { professores: [], convitesSemPerfil: [] }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { professores: [], convitesSemPerfil: [] }

  type ConviteProf = {
    id: string; email: string; nome: string | null; status: string
    expira_em: string; enviado: boolean; disciplinas_ids: string[]
  }

  const [{ data: professores }, convitesResult] = await Promise.all([
    admin
      .from('perfis')
      .select(`
        id, nome, email, telefone, cpf, data_nascimento, avatar_url, ativo,
        status_registro, data_admissao, data_desligamento, turnos_disponibilidade,
        segmentos_atuacao, observacoes,
        disciplinas:professor_disciplinas(
          disciplina_id,
          segmento,
          disciplina:disciplinas(id, nome, categoria)
        )
      `)
      .eq('escola_id', escolaId)
      .eq('perfil', 'professor')
      .order('nome'),

    admin
      .from('convites')
      .select('id, email, nome, status, expira_em, enviado, disciplinas_ids')
      .eq('escola_id', escolaId)
      .eq('perfil', 'professor')
      .eq('status', 'pendente')
      .order('criado_em', { ascending: false }),
  ])

  const convites: ConviteProf[] = (convitesResult.data ?? []) as ConviteProf[]
  const emailsComPerfil = new Set((professores ?? []).map(p => p.email))

  // Último convite pendente por e-mail (para anexar ao perfil)
  const convitePorEmail = new Map<string, ConviteProf>()
  for (const c of convites) {
    if (!convitePorEmail.has(c.email)) convitePorEmail.set(c.email, c)
  }

  return {
    professores: (professores ?? []).map(p => {
      const disciplinas = ((p.disciplinas as any[]) ?? [])
        .map((d: any) => ({
          id:        d.disciplina?.id        as string,
          nome:      d.disciplina?.nome      as string,
          categoria: d.disciplina?.categoria as string,
          segmento:  (d.segmento ?? '')      as string,
        }))
        .filter(d => d.id)
      const convite = convitePorEmail.get(p.email)
      return { ...p, disciplinas, convite_id: convite?.id ?? null }
    }),
    convitesSemPerfil: convites.filter(c => !emailsComPerfil.has(c.email)),
  }
}

// ── Listar disciplinas + segmentos da escola ──────────────────────────────────

export async function listarDisciplinas() {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { disciplinas: [], segmentosEscola: [] as string[] }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { disciplinas: [], segmentosEscola: [] as string[] }

  const [discResult, escolaResult] = await Promise.all([
    admin
      .from('disciplinas')
      .select('id, nome, categoria, segmentos')
      .eq('escola_id', escolaId)
      .eq('ativo', true)
      .order('categoria')
      .order('nome'),
    admin
      .from('escolas')
      .select('segmentos')
      .eq('id', escolaId)
      .single(),
  ])

  return {
    disciplinas: (discResult.data ?? []) as { id: string; nome: string; categoria: string; segmentos: string[] }[],
    segmentosEscola: (escolaResult.data?.segmentos ?? []) as string[],
  }
}

// ── Cadastrar novo professor (sem enviar convite) ─────────────────────────────
// O form envia pares "segmento::disciplina_id". O convite armazena lista plana;
// os pares com segmento são gravados em professor_disciplinas no perfil
// pré-criado.

export async function cadastrarProfessorForm(fd: FormData) {
  const admin = createAdminClient()
  const supabase = createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const pares = extrairPares(fd)
  const email = (fd.get('email') as string || '').trim().toLowerCase()
  const cpf = normalizarCpf((fd.get('cpf') as string) || '')
  const turnos = extrairTurnos(fd)
  const segmentosAtuacao = extrairSegmentosAtuacao(fd)
  const observacoes = (fd.get('observacoes') as string) || null

  if (cpf && !validarCpf(cpf)) return { error: 'CPF inválido.' }

  if (cpf) {
    const { data: existentes } = await admin
      .from('perfis')
      .select('id, cpf, status_registro')
      .eq('escola_id', escolaId)
      .eq('perfil', 'professor')
      .neq('status_registro', 'cancelado')

    const duplicado = (existentes ?? []).some(p => normalizarCpf(p.cpf ?? '') === cpf)
    if (duplicado) return { error: 'Já existe um professor com este CPF para esta escola.' }
  }

  const result = await registrarSemConvite({
    email,
    perfil:          'professor',
    nome:            (fd.get('nome')            as string) || undefined,
    telefone:        (fd.get('telefone')        as string) || undefined,
    cpf:             cpf || undefined,
    data_nascimento: (fd.get('data_nascimento') as string) || undefined,
    data_admissao:   (fd.get('data_admissao')   as string) || undefined,
    turnos_disponibilidade: turnos,
    segmentos_atuacao: segmentosAtuacao,
    observacoes:     observacoes || undefined,
    disciplinas_ids: pares.map(p => p.disciplina_id),
  })

  if (result && 'error' in result && result.error) return result

  // Perfil foi pré-criado — gravar disciplinas com segmento e foto
  const { data: { user: userAtual } } = await supabase.auth.getUser()
  const escolaIdAtual = userAtual ? await getEscolaId(userAtual.id) : null
  if (!escolaIdAtual) return result

  const { data: perfil } = await admin
    .from('perfis')
    .select('id')
    .eq('email', email)
    .eq('escola_id', escolaIdAtual)
    .eq('perfil', 'professor')
    .maybeSingle()

  if (perfil) {
    await admin.from('perfis')
      .update({ turnos_disponibilidade: turnos, segmentos_atuacao: segmentosAtuacao, observacoes })
      .eq('id', perfil.id)
    if (pares.length > 0) {
      await admin.from('professor_disciplinas').insert(
        pares.map(({ segmento, disciplina_id }) => ({
          escola_id:    escolaIdAtual,
          professor_id: perfil.id,
          disciplina_id,
          segmento,
        }))
      )
    }

    const foto = await uploadFoto(admin, fd.get('foto') as File | null, `perfis/${escolaIdAtual}`)
    if (foto?.url) {
      await admin.from('perfis').update({ avatar_url: foto.url }).eq('id', perfil.id)
    }
  }

  REVALIDATE()
  return result
}

function extrairPares(fd: FormData) {
  return (fd.getAll('disciplina_seg') as string[])
    .map(v => {
      const i = v.indexOf('::')
      return i >= 0
        ? { segmento: v.slice(0, i), disciplina_id: v.slice(i + 2) }
        : { segmento: '', disciplina_id: v }
    })
    .filter(p => p.disciplina_id)
}

function extrairTurnos(fd: FormData) {
  return (fd.getAll('turno_disponibilidade') as string[])
    .filter(Boolean)
}

function extrairSegmentosAtuacao(fd: FormData) {
  return (fd.getAll('segmento_atuacao') as string[])
    .filter(Boolean)
}

// ── Editar dados + disciplinas (com segmento) de professor ────────────────────
// Inclui troca de e-mail (o e-mail é o login: atualiza auth + perfil + convites
// pendentes), foto, data de admissão e desligamento (desligamento → status
// 'cancelado' + situação inativa).

export async function editarProfessorForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const professorId    = fd.get('professor_id')     as string
  const nome           = (fd.get('nome')            as string) || null
  const email          = ((fd.get('email')          as string) || '').trim() || null
  const telefone       = (fd.get('telefone')        as string) || null
  const cpf            = normalizarCpf((fd.get('cpf') as string) || '') || null
  const dataNascimento = (fd.get('data_nascimento') as string) || null
  const turnos = extrairTurnos(fd)
  const segmentosAtuacao = extrairSegmentosAtuacao(fd)
  const observacoes = (fd.get('observacoes') as string) || null

  if (!professorId) return { error: 'Professor não informado' }

  const { data: professor } = await admin
    .from('perfis')
    .select('id, escola_id, email, auth_user_id')
    .eq('id', professorId)
    .eq('escola_id', escolaId)
    .eq('perfil', 'professor')
    .single()

  if (!professor) return { error: 'Professor não encontrado' }

  if (cpf && !validarCpf(cpf)) return { error: 'CPF inválido.' }

  if (cpf) {
    const { data: existentes } = await admin
      .from('perfis')
      .select('id, cpf')
      .eq('escola_id', escolaId)
      .eq('perfil', 'professor')
      .neq('status_registro', 'cancelado')

    const duplicado = (existentes ?? []).some(p => normalizarCpf(p.cpf ?? '') === cpf && p.id !== professorId)
    if (duplicado) return { error: 'Já existe um professor com este CPF para esta escola.' }
  }

  const updates: Record<string, unknown> = {}
  if (nome)           updates.nome            = nome
  if (telefone !== null || fd.has('telefone')) updates.telefone = telefone
  if (cpf !== null || fd.has('cpf'))           updates.cpf      = cpf
  if (dataNascimento !== null || fd.has('data_nascimento')) updates.data_nascimento = dataNascimento
  updates.turnos_disponibilidade = turnos
  updates.segmentos_atuacao = segmentosAtuacao
  updates.observacoes = observacoes

  // Troca de e-mail = troca de login
  if (email && email !== professor.email) {
    const { error: authErr } = await admin.auth.admin.updateUserById(
      professor.auth_user_id ?? professor.id,
      { email, email_confirm: true } as any
    )
    if (authErr) return { error: `Erro ao alterar e-mail de login: ${authErr.message}` }

    updates.email = email

    // Convites pendentes acompanham o novo e-mail
    await admin
      .from('convites')
      .update({ email })
      .eq('email', professor.email)
      .eq('escola_id', escolaId)
      .eq('status', 'pendente')
  }

  // Admissão / desligamento
  const deslUpdates = await aplicarDesligamento(admin, professor, fd)
  Object.assign(updates, deslUpdates)

  // Foto
  const foto = await uploadFoto(admin, fd.get('foto') as File | null, `perfis/${escolaId}`)
  if (foto?.error) return { error: foto.error }
  if (foto?.url) updates.avatar_url = foto.url

  if (Object.keys(updates).length > 0) {
    const { error } = await admin.from('perfis')
      .update(updates)
      .eq('id', professorId)
      .eq('escola_id', escolaId)
    if (error) return { error: error.message }
  }

  // Sincroniza disciplinas: apaga tudo e reinsere com segmento
  const pares = extrairPares(fd)

  await admin.from('professor_disciplinas')
    .delete()
    .eq('professor_id', professorId)
    .eq('escola_id', escolaId)

  if (pares.length > 0) {
    await admin.from('professor_disciplinas').insert(
      pares.map(({ segmento, disciplina_id }) => ({
        escola_id:     escolaId,
        professor_id:  professorId,
        disciplina_id,
        segmento,
      }))
    )
  }

  REVALIDATE()
  return { success: true }
}

// ── Editar dados de convite pendente (sem perfil) ─────────────────────────────

export async function editarConviteProfessorForm(fd: FormData) {
  const admin = createAdminClient()
  const supabase = createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const conviteId      = fd.get('convite_id')        as string
  const nome           = (fd.get('nome')             as string) || null
  const email          = (fd.get('email')            as string) || null
  const telefone       = (fd.get('telefone')         as string) || null
  const cpf            = (fd.get('cpf')              as string) || null
  const dataNascimento = (fd.get('data_nascimento')  as string) || null

  const disciplinaIds = extrairPares(fd).map(p => p.disciplina_id)
  const turnos = extrairTurnos(fd)
  const segmentosAtuacao = extrairSegmentosAtuacao(fd)
  const observacoes = (fd.get('observacoes') as string) || null

  if (!conviteId) return { error: 'Convite não informado' }

  const updates: Record<string, unknown> = {
    nome, telefone, cpf, data_nascimento: dataNascimento,
    disciplinas_ids: disciplinaIds,
    turnos_disponibilidade: turnos,
    segmentos_atuacao: segmentosAtuacao,
    observacoes,
  }
  if (email) updates.email = email

  await admin.from('convites')
    .update(updates)
    .eq('id', conviteId)
    .eq('escola_id', escolaId)
    .eq('perfil', 'professor')

  REVALIDATE()
  return { success: true }
}

// ── Convidar / reenviar convite ───────────────────────────────────────────────
// Se o professor tem convite pendente, reenvia. Se não tem (registro antigo),
// cria o convite e envia.

export async function convidarProfessorForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const professorId = fd.get('professor_id') as string
  if (!professorId) return { error: 'Professor não informado' }

  const { data: professor } = await admin
    .from('perfis')
    .select('id, nome, email, telefone, cpf, data_nascimento, status_registro')
    .eq('id', professorId)
    .eq('escola_id', escolaId)
    .eq('perfil', 'professor')
    .single()

  if (!professor) return { error: 'Professor não encontrado' }
  if (professor.status_registro === 'habilitado') {
    return { error: 'Este professor já está habilitado no app.' }
  }

  let { data: convite } = await admin
    .from('convites')
    .select('id')
    .eq('email', professor.email)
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
        email:           professor.email,
        perfil:          'professor',
        nome:            professor.nome,
        telefone:        professor.telefone,
        cpf:             professor.cpf,
        data_nascimento: professor.data_nascimento,
        criado_por:      user.id,
        enviado:         false,
      })
      .select('id')
      .single()
    if (error) return { error: error.message }
    convite = novo
  }

  const result = await reenviarConvite(convite!.id)
  REVALIDATE()
  return result
}

// ── Excluir professor ─────────────────────────────────────────────────────────
// Permitido apenas para registros que nunca se habilitaram (registrado ou
// convidado) e sem vínculos com turmas. Habilitados devem ser desativados.

export async function excluirProfessorForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const professorId = fd.get('professor_id') as string
  if (!professorId) return { error: 'Professor não informado' }

  const { data: professor } = await admin
    .from('perfis')
    .select('id, email, status_registro, auth_user_id')
    .eq('id', professorId)
    .eq('escola_id', escolaId)
    .eq('perfil', 'professor')
    .single()

  if (!professor) return { error: 'Professor não encontrado' }
  if (professor.status_registro === 'habilitado') {
    return { error: 'Professor já habilitado não pode ser excluído. Use o desligamento ou desative-o.' }
  }

  const { count: nVinculos } = await admin
    .from('vinculos_professor')
    .select('*', { count: 'exact', head: true })
    .eq('professor_id', professorId)

  if ((nVinculos ?? 0) > 0) {
    return { error: 'Professor possui vínculos com turmas. Desative-o em vez de excluir.' }
  }

  await admin.from('professor_disciplinas')
    .delete()
    .eq('professor_id', professorId)
    .eq('escola_id', escolaId)

  await admin.from('convites')
    .delete()
    .eq('email', professor.email)
    .eq('escola_id', escolaId)
    .neq('status', 'aceito')

  const { error } = await admin.from('perfis').delete().eq('id', professorId)
  if (error) return { error: error.message }

  // Remove o usuário auth órfão (sem outros perfis)
  const { count: outrosPerfis } = await admin
    .from('perfis')
    .select('*', { count: 'exact', head: true })
    .eq('auth_user_id', professor.auth_user_id ?? professorId)

  if ((outrosPerfis ?? 0) === 0) {
    await admin.auth.admin.deleteUser(professor.auth_user_id ?? professorId).catch(() => {})
  }

  REVALIDATE()
  return { success: true }
}

// ── Desativar / reativar professor (situação) ─────────────────────────────────

export async function desativarProfessorForm(fd: FormData) {
  await mudarSituacao(fd, false)
}

export async function ativarProfessorForm(fd: FormData) {
  await mudarSituacao(fd, true)
}

async function mudarSituacao(fd: FormData, ativo: boolean) {
  const admin = createAdminClient()
  const supabase = createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return

  const professorId = fd.get('professor_id') as string
  if (!professorId) return

  await admin.from('perfis')
    .update({ ativo })
    .eq('id', professorId)
    .eq('escola_id', escolaId)
    .eq('perfil', 'professor')

  REVALIDATE()
}
