'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'

async function getEscolaId(userId: string) {
  const admin = createAdminClient()
  const { data } = await admin.from('perfis').select('escola_id').eq('id', userId).single()
  return data?.escola_id as string | undefined
}

const CAT_VALID = ['obrigatoria', 'complementar', 'extra', 'eletiva'] as const

type PeriodoVigencia = { inicio: string; fim: string | null }

export async function listarDisciplinasGerenciar() {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { disciplinas: [], segmentosEscola: [] as string[] }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { disciplinas: [], segmentosEscola: [] as string[] }

  const [{ data: disciplinas }, { data: escola }] = await Promise.all([
    admin.from('disciplinas')
      .select('id, nome, categoria, ativo, segmentos, periodos_vigencia, vigencia_automatica')
      .eq('escola_id', escolaId)
      .order('categoria')
      .order('nome'),
    admin.from('escolas')
      .select('segmentos')
      .eq('id', escolaId)
      .single(),
  ])

  return {
    disciplinas: (disciplinas ?? []).map(d => ({
      ...d,
      periodos_vigencia: ((d as any).periodos_vigencia ?? []) as PeriodoVigencia[],
      vigencia_automatica: !!(d as any).vigencia_automatica,
    })) as {
      id: string; nome: string; categoria: string; ativo: boolean
      segmentos: string[]; periodos_vigencia: PeriodoVigencia[]; vigencia_automatica: boolean
    }[],
    segmentosEscola: (escola?.segmentos ?? []) as string[],
  }
}

function extrairPeriodos(fd: FormData): PeriodoVigencia[] {
  const inicios = fd.getAll('periodo_inicio') as string[]
  const fins    = fd.getAll('periodo_fim') as string[]
  return inicios
    .map((inicio, i) => ({ inicio, fim: (fins[i] ?? '').trim() || null }))
    .filter(p => p.inicio)
}

export async function criarDisciplina(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const nome      = (fd.get('nome') as string).trim()
  const categoria = fd.get('categoria') as string
  const segmentos = fd.getAll('segmentos') as string[]
  const vigenciaAutomatica = fd.get('vigencia_automatica') === 'on'

  if (!nome) return { error: 'Nome obrigatório' }
  if (!CAT_VALID.includes(categoria as any)) return { error: 'Categoria inválida' }

  const { error } = await admin.from('disciplinas').insert({
    escola_id: escolaId, nome, categoria, segmentos,
    periodos_vigencia: extrairPeriodos(fd),
    vigencia_automatica: vigenciaAutomatica,
  })
  if (error) return { error: error.message }

  revalidatePath('/dashboard/disciplinas')
  revalidatePath('/dashboard/professores')
  return { success: true }
}

export async function editarDisciplina(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const id        = fd.get('id') as string
  const nome      = (fd.get('nome') as string).trim()
  const categoria = fd.get('categoria') as string
  const segmentos = fd.getAll('segmentos') as string[]
  const vigenciaAutomatica = fd.get('vigencia_automatica') === 'on'

  if (!id || !nome) return { error: 'Dados incompletos' }
  if (!CAT_VALID.includes(categoria as any)) return { error: 'Categoria inválida' }

  const { error } = await admin.from('disciplinas')
    .update({
      nome, categoria, segmentos,
      periodos_vigencia: extrairPeriodos(fd),
      vigencia_automatica: vigenciaAutomatica,
    })
    .eq('id', id)
    .eq('escola_id', escolaId)
  if (error) return { error: error.message }

  revalidatePath('/dashboard/disciplinas')
  revalidatePath('/dashboard/professores')
  return { success: true }
}

export async function toggleDisciplina(id: string, ativo: boolean) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const { error } = await admin.from('disciplinas')
    .update({ ativo })
    .eq('id', id)
    .eq('escola_id', escolaId)
  if (error) return { error: error.message }

  revalidatePath('/dashboard/disciplinas')
  revalidatePath('/dashboard/professores')
  return { success: true }
}

export async function excluirDisciplina(id: string) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const [{ count: cntProf }, { count: cntTurma }] = await Promise.all([
    admin.from('professor_disciplinas')
      .select('*', { count: 'exact', head: true })
      .eq('disciplina_id', id),
    admin.from('turma_disciplinas')
      .select('*', { count: 'exact', head: true })
      .eq('disciplina_id', id),
  ])

  if ((cntProf ?? 0) > 0 || (cntTurma ?? 0) > 0) {
    return { error: 'Disciplina possui vínculos ativos. Desative-a em vez de excluir.' }
  }

  const { error } = await admin.from('disciplinas')
    .delete()
    .eq('id', id)
    .eq('escola_id', escolaId)
  if (error) return { error: error.message }

  revalidatePath('/dashboard/disciplinas')
  revalidatePath('/dashboard/professores')
  return { success: true }
}
