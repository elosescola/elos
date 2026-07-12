'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { uploadFoto, uploadAnexoMedicamento } from '@/modules/pessoas/helpers'
import { normalizarCpf, validarCpf } from '@/lib/masks'
import type { SupabaseClient } from '@supabase/supabase-js'

async function getEscolaId(userId: string) {
  const admin = createAdminClient()
  const { data } = await admin
    .from('perfis').select('escola_id').eq('id', userId).single()
  return data?.escola_id as string | undefined
}

// Normaliza e critica o CPF de um campo de formulário. CPF é opcional — campo
// vazio retorna sem erro. Quando informado, precisa passar na validação de
// dígitos verificadores (src/lib/masks.ts).
function lerCpfCampo(raw: FormDataEntryValue | null): { cpf: string | null; error?: string } {
  const texto = typeof raw === 'string' ? raw.trim() : ''
  if (!texto) return { cpf: null }
  const cpf = normalizarCpf(texto)
  if (!validarCpf(cpf)) return { cpf: null, error: 'CPF inválido.' }
  return { cpf }
}

// Verifica se já existe um aluno ATIVO com o mesmo CPF na escola (item 1 do
// cadastro de alunos). `excluirAlunoId` evita falso-positivo ao editar o
// próprio aluno.
async function existeAlunoAtivoComCpf(
  admin: SupabaseClient, escolaId: string, cpf: string, excluirAlunoId?: string
) {
  let query = admin.from('alunos')
    .select('id').eq('escola_id', escolaId).eq('cpf', cpf).eq('ativo', true)
  if (excluirAlunoId) query = query.neq('id', excluirAlunoId)
  const { data } = await query.maybeSingle()
  return !!data
}

// Verifica se o aluno já tem outro responsável cadastrado com o mesmo CPF
// (item 3 do cadastro de alunos).
async function existeResponsavelComCpf(
  admin: SupabaseClient, alunoId: string, cpf: string, excluirResponsavelId?: string
) {
  let query = admin.from('aluno_responsaveis')
    .select('id').eq('aluno_id', alunoId).eq('cpf', cpf)
  if (excluirResponsavelId) query = query.neq('id', excluirResponsavelId)
  const { data } = await query.maybeSingle()
  return !!data
}

// ── Criar aluno ───────────────────────────────────────────────────────────────

export async function criarAluno(formData: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const { cpf, error: erroCpf } = lerCpfCampo(formData.get('cpf'))
  if (erroCpf) return { error: erroCpf }
  if (cpf && await existeAlunoAtivoComCpf(admin, escolaId, cpf)) {
    return { error: 'Já existe um aluno ativo cadastrado com este CPF.' }
  }

  const { data: aluno, error } = await admin.from('alunos').insert({
    escola_id:       escolaId,
    matricula:       formData.get('matricula') as string,
    nome:            formData.get('nome') as string,
    cpf,
    data_nascimento: (formData.get('data_nascimento') as string) || null,
    telefone:        (formData.get('telefone') as string) || null,
    email:           (formData.get('email') as string) || null,
    endereco: {
      rua:     (formData.get('rua') as string) || null,
      numero:  (formData.get('numero') as string) || null,
      bairro:  (formData.get('bairro') as string) || null,
      cidade:  (formData.get('cidade') as string) || null,
      estado:  (formData.get('estado') as string) || null,
      cep:     (formData.get('cep') as string) || null,
    },
  }).select().single()

  if (error) {
    if (error.code === '23505') return { error: 'Já existe um aluno ativo cadastrado com este CPF.' }
    return { error: error.message }
  }

  revalidatePath('/dashboard/alunos')
  return { success: true, aluno_id: aluno.id }
}

// ── Atualizar aluno ───────────────────────────────────────────────────────────

export async function atualizarAluno(alunoId: string, formData: FormData) {
  const admin = createAdminClient()

  const { data: aluno } = await admin.from('alunos').select('escola_id').eq('id', alunoId).single()
  if (!aluno) return { error: 'Aluno não encontrado' }

  const { cpf, error: erroCpf } = lerCpfCampo(formData.get('cpf'))
  if (erroCpf) return { error: erroCpf }
  if (cpf && await existeAlunoAtivoComCpf(admin, aluno.escola_id, cpf, alunoId)) {
    return { error: 'Já existe um aluno ativo cadastrado com este CPF.' }
  }

  const updates: Record<string, unknown> = {
    matricula:       formData.get('matricula') as string,
    nome:            formData.get('nome') as string,
    cpf,
    data_nascimento: (formData.get('data_nascimento') as string) || null,
    telefone:        (formData.get('telefone') as string) || null,
    email:           (formData.get('email') as string) || null,
    observacoes:     (formData.get('observacoes') as string) || null,
    pais_separados:  formData.get('pais_separados') === 'on',
    endereco: {
      rua:    (formData.get('rua') as string) || null,
      numero: (formData.get('numero') as string) || null,
      bairro: (formData.get('bairro') as string) || null,
      cidade: (formData.get('cidade') as string) || null,
      estado: (formData.get('estado') as string) || null,
      cep:    (formData.get('cep') as string) || null,
    },
  }

  // Foto do aluno
  const foto = await uploadFoto(admin, formData.get('foto') as File | null, `alunos/${aluno.escola_id}`)
  if (foto?.error) return { error: foto.error }
  if (foto?.url) updates.foto_url = foto.url

  const { error } = await admin.from('alunos').update(updates).eq('id', alunoId)

  if (error) {
    if (error.code === '23505') return { error: 'Já existe um aluno ativo cadastrado com este CPF.' }
    return { error: error.message }
  }

  revalidatePath(`/dashboard/alunos/${alunoId}`)
  return { success: true }
}

// Indicador de pais separados (grupo Filiação)
export async function setPaisSeparados(alunoId: string, valor: boolean) {
  const admin = createAdminClient()
  const { error } = await admin.from('alunos').update({ pais_separados: valor }).eq('id', alunoId)
  if (error) return { error: error.message }
  revalidatePath(`/dashboard/alunos/${alunoId}`)
  return { success: true }
}

// ── Responsáveis ──────────────────────────────────────────────────────────────

export async function criarResponsavel(data: {
  aluno_id: string
  escola_id: string
  nome: string
  cpf?: string
  telefone?: string
  email?: string
  grau_parentesco: string
  responsavel_financeiro: boolean
  falecido?: boolean
}) {
  const admin = createAdminClient()

  const { cpf, error: erroCpf } = lerCpfCampo(data.cpf ?? null)
  if (erroCpf) return { error: erroCpf }
  if (cpf && await existeResponsavelComCpf(admin, data.aluno_id, cpf)) {
    return { error: 'Já existe um responsável cadastrado com este CPF para este aluno.' }
  }

  const { data: resp, error } = await admin.from('aluno_responsaveis').insert({
    escola_id:              data.escola_id,
    aluno_id:               data.aluno_id,
    nome:                   data.nome,
    cpf,
    telefone:               data.telefone || null,
    email:                  data.email || null,
    grau_parentesco:        data.grau_parentesco,
    responsavel_financeiro: data.responsavel_financeiro,
    falecido:               data.falecido ?? false,
  }).select().single()

  if (error) {
    if (error.code === '23505') return { error: 'Já existe um responsável cadastrado com este CPF para este aluno.' }
    return { error: error.message }
  }

  revalidatePath(`/dashboard/alunos/${data.aluno_id}`)
  return { success: true, responsavel_id: resp.id }
}

export async function atualizarResponsavel(responsavelId: string, alunoId: string, formData: FormData) {
  const admin = createAdminClient()

  const { cpf, error: erroCpf } = lerCpfCampo(formData.get('cpf'))
  if (erroCpf) return { error: erroCpf }
  if (cpf && await existeResponsavelComCpf(admin, alunoId, cpf, responsavelId)) {
    return { error: 'Já existe um responsável cadastrado com este CPF para este aluno.' }
  }

  const { error } = await admin.from('aluno_responsaveis').update({
    nome:                   formData.get('nome') as string,
    cpf,
    telefone:               (formData.get('telefone') as string) || null,
    email:                  (formData.get('email') as string) || null,
    grau_parentesco:        formData.get('grau_parentesco') as string,
    responsavel_financeiro: formData.get('responsavel_financeiro') === 'on',
    falecido:               formData.get('falecido') === 'on',
  }).eq('id', responsavelId)

  if (error) {
    if (error.code === '23505') return { error: 'Já existe um responsável cadastrado com este CPF para este aluno.' }
    return { error: error.message }
  }

  revalidatePath(`/dashboard/alunos/${alunoId}`)
  return { success: true }
}

export async function removerResponsavel(responsavelId: string, alunoId: string) {
  const admin = createAdminClient()
  await admin.from('aluno_responsaveis').delete().eq('id', responsavelId)
  revalidatePath(`/dashboard/alunos/${alunoId}`)
  return { success: true }
}

// ── Alergias ──────────────────────────────────────────────────────────────────

export async function criarAlergia(data: {
  aluno_id: string
  escola_id: string
  nome: string
  gravidade?: string
  observacoes?: string
}) {
  const admin = createAdminClient()

  const { error } = await admin.from('aluno_alergias').insert({
    escola_id:   data.escola_id,
    aluno_id:    data.aluno_id,
    nome:        data.nome,
    gravidade:   data.gravidade || null,
    observacoes: data.observacoes || null,
  })

  if (error) return { error: error.message }

  revalidatePath(`/dashboard/alunos/${data.aluno_id}`)
  return { success: true }
}

export async function atualizarAlergia(alergiaId: string, alunoId: string, formData: FormData) {
  const admin = createAdminClient()

  const { error } = await admin.from('aluno_alergias').update({
    nome:        formData.get('nome') as string,
    gravidade:   (formData.get('gravidade') as string) || null,
    observacoes: (formData.get('observacoes') as string) || null,
  }).eq('id', alergiaId)

  if (error) return { error: error.message }

  revalidatePath(`/dashboard/alunos/${alunoId}`)
  return { success: true }
}

export async function removerAlergia(alergiaId: string, alunoId: string) {
  const admin = createAdminClient()
  await admin.from('aluno_alergias').delete().eq('id', alergiaId)
  revalidatePath(`/dashboard/alunos/${alunoId}`)
  return { success: true }
}

// ── Medicamentos ──────────────────────────────────────────────────────────────

function lerHorarios(formData: FormData): string[] {
  return ((formData.get('horarios') as string) || '')
    .split(',').map(h => h.trim()).filter(Boolean)
}

export async function criarMedicamento(alunoId: string, escolaId: string, formData: FormData) {
  const admin = createAdminClient()

  const anexo = await uploadAnexoMedicamento(admin, formData.get('anexo') as File | null, `medicamentos/${escolaId}`)
  if (anexo?.error) return { error: anexo.error }

  const { error } = await admin.from('aluno_medicamentos').insert({
    escola_id:       escolaId,
    aluno_id:        alunoId,
    nome:            formData.get('nome') as string,
    posologia:       (formData.get('posologia') as string) || null,
    horarios:        lerHorarios(formData),
    uso_continuo:    formData.get('uso_continuo') === 'on',
    vigencia_inicio: (formData.get('vigencia_inicio') as string) || null,
    vigencia_fim:    (formData.get('vigencia_fim') as string) || null,
    observacoes:     (formData.get('observacoes') as string) || null,
    anexos:          anexo?.path ? [{ path: anexo.path, nome: anexo.nome, tipo: anexo.tipo }] : [],
  })

  if (error) return { error: error.message }

  revalidatePath(`/dashboard/alunos/${alunoId}`)
  return { success: true }
}

export async function atualizarMedicamento(
  medicamentoId: string, alunoId: string, escolaId: string, formData: FormData
) {
  const admin = createAdminClient()

  const updates: Record<string, unknown> = {
    nome:            formData.get('nome') as string,
    posologia:       (formData.get('posologia') as string) || null,
    horarios:        lerHorarios(formData),
    uso_continuo:    formData.get('uso_continuo') === 'on',
    vigencia_inicio: (formData.get('vigencia_inicio') as string) || null,
    vigencia_fim:    (formData.get('vigencia_fim') as string) || null,
    observacoes:     (formData.get('observacoes') as string) || null,
  }

  const anexo = await uploadAnexoMedicamento(admin, formData.get('anexo') as File | null, `medicamentos/${escolaId}`)
  if (anexo?.error) return { error: anexo.error }
  if (anexo?.path) {
    const { data: atual } = await admin.from('aluno_medicamentos').select('anexos').eq('id', medicamentoId).single()
    const anexosAtuais = (atual?.anexos as { path: string; nome: string; tipo: string }[]) ?? []
    updates.anexos = [...anexosAtuais, { path: anexo.path, nome: anexo.nome, tipo: anexo.tipo }]
  }

  const { error } = await admin.from('aluno_medicamentos').update(updates).eq('id', medicamentoId)

  if (error) return { error: error.message }

  revalidatePath(`/dashboard/alunos/${alunoId}`)
  return { success: true }
}

export async function removerMedicamento(medicamentoId: string, alunoId: string) {
  const admin = createAdminClient()
  await admin.from('aluno_medicamentos').delete().eq('id', medicamentoId)
  revalidatePath(`/dashboard/alunos/${alunoId}`)
  return { success: true }
}

export async function removerAnexoMedicamento(medicamentoId: string, alunoId: string, anexoPath: string) {
  const admin = createAdminClient()

  const { data: atual } = await admin.from('aluno_medicamentos').select('anexos').eq('id', medicamentoId).single()
  const anexosAtuais = ((atual?.anexos as { path: string }[]) ?? []).filter(a => a.path !== anexoPath)

  await admin.from('aluno_medicamentos').update({ anexos: anexosAtuais }).eq('id', medicamentoId)
  await admin.storage.from('medicamentos-anexos').remove([anexoPath])

  revalidatePath(`/dashboard/alunos/${alunoId}`)
  return { success: true }
}

// ── Convidar aluno para o app ─────────────────────────────────────────────────

export async function convidarAluno(alunoId: string) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: aluno } = await admin
    .from('alunos')
    .select('escola_id, nome, email, perfil_id')
    .eq('id', alunoId)
    .single()

  if (!aluno) return { error: 'Aluno não encontrado' }
  if (aluno.perfil_id) return { error: 'Este aluno já tem conta no app.' }
  if (!aluno.email) return { error: 'Aluno sem e-mail cadastrado. Adicione um e-mail antes de convidar.' }

  // Cancelar convites pendentes anteriores
  await admin
    .from('convites')
    .update({ status: 'cancelado' })
    .eq('aluno_cadastro_id', alunoId)
    .eq('status', 'pendente')

  // Criar novo convite
  const { data: convite, error } = await admin.from('convites').insert({
    escola_id:          aluno.escola_id,
    email:              aluno.email,
    perfil:             'aluno',
    nome:               aluno.nome,
    criado_por:         user.id,
    aluno_cadastro_id:  alunoId,
  }).select().single()

  if (error) return { error: error.message }

  // Enviar e-mail via Edge Function
  const { data: escola } = await admin
    .from('escolas').select('nome').eq('id', aluno.escola_id).single()

  await admin.functions.invoke('enviar-convite', {
    body: {
      to:         aluno.email,
      nome:       aluno.nome,
      escolaNome: escola?.nome || 'Escola',
      perfil:     'Aluno(a)',
      link:       `${process.env.NEXT_PUBLIC_APP_URL}/convite/${convite.token}`,
      expiraDias: 7,
    },
  })

  revalidatePath(`/dashboard/alunos/${alunoId}`)
  return { success: true }
}

// ── Convidar responsável para o app ──────────────────────────────────────────

export async function convidarResponsavel(responsavelId: string, alunoId: string) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: resp } = await admin
    .from('aluno_responsaveis')
    .select('escola_id, nome, email, cpf, grau_parentesco, perfil_id')
    .eq('id', responsavelId)
    .single()

  if (!resp) return { error: 'Responsável não encontrado' }
  if (resp.perfil_id) return { error: 'Este responsável já tem conta no app.' }
  if (!resp.email) return { error: 'Responsável sem e-mail cadastrado.' }

  // Buscar perfil_id do aluno no app (para vinculos_responsavel depois)
  const { data: aluno } = await admin
    .from('alunos').select('perfil_id').eq('id', alunoId).single()

  // Cancelar convites pendentes anteriores
  await admin
    .from('convites')
    .update({ status: 'cancelado' })
    .eq('responsavel_cadastro_id', responsavelId)
    .eq('status', 'pendente')

  const { data: convite, error } = await admin.from('convites').insert({
    escola_id:               resp.escola_id,
    email:                   resp.email,
    perfil:                  'responsavel',
    nome:                    resp.nome,
    criado_por:              user.id,
    responsavel_cadastro_id: responsavelId,
    // Passar aluno_id do perfis para criar vinculos_responsavel ao aceitar
    aluno_id:                aluno?.perfil_id || null,
  }).select().single()

  if (error) return { error: error.message }

  const { data: escola } = await admin
    .from('escolas').select('nome').eq('id', resp.escola_id).single()

  await admin.functions.invoke('enviar-convite', {
    body: {
      to:         resp.email,
      nome:       resp.nome,
      escolaNome: escola?.nome || 'Escola',
      perfil:     resp.grau_parentesco || 'Responsável',
      link:       `${process.env.NEXT_PUBLIC_APP_URL}/convite/${convite.token}`,
      expiraDias: 7,
    },
  })

  revalidatePath(`/dashboard/alunos/${alunoId}`)
  return { success: true }
}
