'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'

function hoje() {
  return new Date().toISOString().split('T')[0]
}

async function getProfessorId() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  return user.id
}

// ── Turmas e disciplinas do professor logado ──────────────────────────────────

export async function listarMinhasTurmasDisciplinas() {
  const professorId = await getProfessorId()
  if (!professorId) return { vinculos: [], chamadas: [] }

  const admin = createAdminClient()

  const [vinculosResult, chamadasResult] = await Promise.all([
    admin
      .from('vinculos_professor')
      .select(`
        id,
        turma:turmas(id, nome, serie, segmento, turno),
        disciplina:disciplinas(id, nome, categoria)
      `)
      .eq('professor_id', professorId)
      .eq('ativo', true)
      .order('turma_id'),

    admin
      .from('chamadas')
      .select('id, turma_id, disciplina_id, status')
      .eq('professor_id', professorId)
      .eq('data', hoje()),
  ])

  return {
    vinculos: ((vinculosResult.data ?? []) as any[]).map((v: any) => ({
      id:          v.id as string,
      turma:       (Array.isArray(v.turma) ? v.turma[0] : v.turma) as { id: string; nome: string; serie: string; segmento: string; turno: string },
      disciplina:  (Array.isArray(v.disciplina) ? v.disciplina[0] : v.disciplina) as { id: string; nome: string; categoria: string },
    })).filter((v: any) => v.turma?.id && v.disciplina?.id),
    chamadas: (chamadasResult.data ?? []) as {
      id: string; turma_id: string; disciplina_id: string; status: string
    }[],
  }
}

// ── Alunos de uma turma (para o formulário de chamada) ────────────────────────

export async function buscarAlunosTurma(turmaId: string) {
  const admin = createAdminClient()

  const { data } = await admin
    .from('vinculos_aluno')
    .select(`
      numero,
      aluno:perfis(id, nome, avatar_url)
    `)
    .eq('turma_id', turmaId)
    .eq('ativo', true)
    .order('numero', { ascending: true, nullsFirst: false })

  const alunos = ((data ?? []) as any[])
    .map(v => ({ numero: v.numero as number | null, ...v.aluno as { id: string; nome: string; avatar_url: string | null } }))
    .filter(a => a.id)
    .sort((a, b) => {
      if (a.numero !== null && b.numero !== null) return a.numero - b.numero
      if (a.numero !== null) return -1
      if (b.numero !== null) return 1
      return a.nome.localeCompare(b.nome, 'pt-BR')
    })

  return alunos
}

// ── Chamada existente + presenças ─────────────────────────────────────────────

export async function buscarChamadaHoje(turmaId: string, disciplinaId: string) {
  const professorId = await getProfessorId()
  if (!professorId) return null

  const admin = createAdminClient()

  const { data: chamada } = await admin
    .from('chamadas')
    .select('id, status')
    .eq('turma_id', turmaId)
    .eq('disciplina_id', disciplinaId)
    .eq('professor_id', professorId)
    .eq('data', hoje())
    .maybeSingle()

  if (!chamada) return null

  const { data: presencas } = await admin
    .from('presencas')
    .select('aluno_id, presente, justificada, motivo')
    .eq('chamada_id', chamada.id)

  return {
    ...chamada,
    presencas: (presencas ?? []) as {
      aluno_id: string; presente: boolean; justificada: boolean; motivo: string | null
    }[],
  }
}

// ── Salvar chamada (criar se não existir + upsert presenças) ──────────────────

export async function salvarChamadaForm(fd: FormData) {
  const professorId = await getProfessorId()
  if (!professorId) return { error: 'Não autenticado' }

  const admin = createAdminClient()

  const turmaId      = fd.get('turma_id')      as string
  const disciplinaId = fd.get('disciplina_id') as string
  const data         = (fd.get('data') as string) || hoje()

  if (!turmaId || !disciplinaId) return { error: 'Dados incompletos' }

  const { data: perfil } = await admin
    .from('perfis').select('escola_id').eq('id', professorId).single()
  if (!perfil) return { error: 'Perfil não encontrado' }

  // Cria ou reutiliza a chamada do dia
  let chamadaId: string
  const { data: existente } = await admin
    .from('chamadas')
    .select('id')
    .eq('turma_id', turmaId)
    .eq('disciplina_id', disciplinaId)
    .eq('professor_id', professorId)
    .eq('data', data)
    .maybeSingle()

  if (existente) {
    chamadaId = existente.id
  } else {
    const { data: nova, error: errChamada } = await admin
      .from('chamadas')
      .insert({
        escola_id:     perfil.escola_id,
        turma_id:      turmaId,
        disciplina_id: disciplinaId,
        professor_id:  professorId,
        data,
        status: 'aberta',
      })
      .select('id')
      .single()
    if (errChamada) return { error: errChamada.message }
    chamadaId = nova.id
  }

  // Parse presenças — vêm como "presenca_<aluno_id>" = "true" | "false"
  const presencas: { chamada_id: string; aluno_id: string; presente: boolean }[] = []
  fd.forEach((value, key) => {
    if (key.startsWith('presenca_')) {
      const alunoId = key.slice('presenca_'.length)
      presencas.push({ chamada_id: chamadaId, aluno_id: alunoId, presente: value === 'true' })
    }
  })

  if (presencas.length > 0) {
    const { error: errPres } = await admin
      .from('presencas')
      .upsert(presencas, { onConflict: 'chamada_id,aluno_id' })
    if (errPres) return { error: errPres.message }
  }

  // Fecha a chamada após salvar
  await admin.from('chamadas').update({ status: 'fechada' }).eq('id', chamadaId)

  revalidatePath('/dashboard/chamada')
  return { success: true, chamadaId }
}

// ── Histórico de chamadas (últimas 30 dias, por turma) ────────────────────────

export async function listarHistoricoChamadas(turmaId: string, disciplinaId: string) {
  const professorId = await getProfessorId()
  if (!professorId) return []

  const admin = createAdminClient()
  const trintaDiasAtras = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]

  const { data } = await admin
    .from('chamadas')
    .select(`
      id, data, status,
      presencas(aluno_id, presente)
    `)
    .eq('turma_id', turmaId)
    .eq('disciplina_id', disciplinaId)
    .eq('professor_id', professorId)
    .gte('data', trintaDiasAtras)
    .order('data', { ascending: false })
    .limit(30)

  return (data ?? []).map(c => {
    const ps = (c.presencas as any[]) ?? []
    return {
      id:       c.id,
      data:     c.data,
      status:   c.status,
      total:    ps.length,
      presentes: ps.filter((p: any) => p.presente).length,
    }
  })
}
