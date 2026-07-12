'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { disciplinaVigenteNoAno } from '@/lib/utils'

// ── Helpers ───────────────────────────────────────────────────────────────────

function hoje() {
  return new Date().toISOString().split('T')[0]
}

async function getEscolaId(userId: string) {
  const admin = createAdminClient()
  const { data } = await admin
    .from('perfis').select('escola_id').eq('id', userId).single()
  return data?.escola_id as string | undefined
}

// Adiciona ou re-ativa alunos e seus responsáveis num canal
async function adicionarAlunosAoCanal(canalId: string, turmaId: string) {
  const admin = createAdminClient()
  const { data: vinculos } = await admin
    .from('vinculos_aluno')
    .select('aluno_id')
    .eq('turma_id', turmaId)
    .eq('ativo', true)

  if (!vinculos?.length) return

  await admin.from('canal_participantes').upsert(
    vinculos.map(v => ({ canal_id: canalId, usuario_id: v.aluno_id, papel: 'membro', ativo: true })),
    { onConflict: 'canal_id,usuario_id' }
  )

  const { data: responsaveis } = await admin
    .from('vinculos_responsavel')
    .select('responsavel_id')
    .in('aluno_id', vinculos.map(v => v.aluno_id))

  if (responsaveis?.length) {
    const unicos = Array.from(new Set(responsaveis.map(r => r.responsavel_id)))
    await admin.from('canal_participantes').upsert(
      unicos.map(id => ({ canal_id: canalId, usuario_id: id, papel: 'membro', ativo: true })),
      { onConflict: 'canal_id,usuario_id' }
    )
  }
}

// Cria canal de transmissão para turma+disciplina (se ainda não existir)
// Retorna o canal_id (criado ou existente)
async function garantirCanal(
  escolaId: string,
  turmaId: string,
  disciplinaId: string,
  professorId: string
): Promise<string | null> {
  const admin = createAdminClient()

  const { data: existente } = await admin
    .from('canais')
    .select('id')
    .eq('escola_id', escolaId)
    .eq('turma_id', turmaId)
    .eq('disciplina_id', disciplinaId)
    .eq('ativo', true)
    .single()

  if (existente) return existente.id

  const [{ data: turma }, { data: disciplina }] = await Promise.all([
    admin.from('turmas').select('nome, serie').eq('id', turmaId).single(),
    admin.from('disciplinas').select('nome').eq('id', disciplinaId).single(),
  ])

  const { data: canal } = await admin
    .from('canais')
    .insert({
      escola_id:     escolaId,
      tipo:          'transmissao',
      setor:         'professor',
      nome:          `${disciplina?.nome} — ${turma?.serie} ${turma?.nome}`,
      turma_id:      turmaId,
      disciplina_id: disciplinaId,
      criado_por:    professorId,
    })
    .select()
    .single()

  if (!canal) return null

  await admin.from('canal_participantes').insert({
    canal_id: canal.id, usuario_id: professorId, papel: 'admin',
  })
  await adicionarAlunosAoCanal(canal.id, turmaId)

  return canal.id
}

// Busca ou cria o ano letivo para o ano informado
async function garantirAnoLetivo(escolaId: string, ano: number): Promise<string | null> {
  const admin = createAdminClient()

  const { data: existente } = await admin
    .from('anos_letivos')
    .select('id')
    .eq('escola_id', escolaId)
    .eq('ano', ano)
    .maybeSingle()

  if (existente) return existente.id

  const { data: novo } = await admin
    .from('anos_letivos')
    .insert({ escola_id: escolaId, ano, ativo: ano === new Date().getFullYear() })
    .select('id')
    .single()
  return novo?.id ?? null
}

// Disciplinas aplicáveis a uma turma: do segmento (ou sem segmento definido) e
// vigentes no ano (sem períodos definidos = vigente sempre)
async function disciplinasDaTurma(escolaId: string, segmento: string, ano: number) {
  const admin = createAdminClient()
  const { data: disciplinas } = await admin
    .from('disciplinas')
    .select('id, categoria, segmentos, periodos_vigencia')
    .eq('escola_id', escolaId)
    .eq('ativo', true)

  return (disciplinas ?? []).filter(d => {
    const segs = (d.segmentos ?? []) as string[]
    const segmentoOk = segs.length === 0 || segs.includes(segmento)
    const anoOk = disciplinaVigenteNoAno((d as any).periodos_vigencia, ano)
    return segmentoOk && anoOk
  })
}

// Atribui automaticamente o professor quando existe exatamente UM professor
// ativo habilitado para a disciplina no segmento da turma.
async function autoAtribuirProfessores(
  escolaId: string,
  turmaId: string,
  segmento: string,
  disciplinaIds: string[]
) {
  const admin = createAdminClient()
  if (disciplinaIds.length === 0) return

  const { data: habilitacoes } = await admin
    .from('professor_disciplinas')
    .select('professor_id, disciplina_id, segmento, professor:perfis(id, ativo)')
    .eq('escola_id', escolaId)
    .in('disciplina_id', disciplinaIds)

  const porDisciplina = new Map<string, Set<string>>()
  for (const h of habilitacoes ?? []) {
    const profAtivo = (h.professor as any)?.ativo === true
    const segOk = h.segmento === segmento || h.segmento === ''
    if (!profAtivo || !segOk) continue
    if (!porDisciplina.has(h.disciplina_id)) porDisciplina.set(h.disciplina_id, new Set())
    porDisciplina.get(h.disciplina_id)!.add(h.professor_id)
  }

  for (const [disciplinaId, profs] of Array.from(porDisciplina.entries())) {
    if (profs.size !== 1) continue
    const professorId = Array.from(profs)[0]

    // Não sobrescreve atribuição existente
    const { data: vinculoAtivo } = await admin
      .from('vinculos_professor')
      .select('id')
      .eq('turma_id', turmaId)
      .eq('disciplina_id', disciplinaId)
      .is('fim', null)
      .maybeSingle()
    if (vinculoAtivo) continue

    await admin.from('vinculos_professor').insert({
      escola_id:     escolaId,
      professor_id:  professorId,
      turma_id:      turmaId,
      disciplina_id: disciplinaId,
      inicio:        hoje(),
      ativo:         true,
    })
    await garantirCanal(escolaId, turmaId, disciplinaId, professorId)
  }
}

// ── Criar turma ───────────────────────────────────────────────────────────────
// Cria a turma, inicializa turma_disciplinas somente com as disciplinas do
// segmento vigentes no ano e atribui automaticamente professores quando só há
// um professor ativo habilitado para a disciplina/segmento.

export async function criarTurma(formData: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const ano = parseInt(formData.get('ano') as string)
  if (!ano || isNaN(ano)) return { error: 'Ano letivo inválido' }

  const segmento = formData.get('segmento') as string
  const anoLetivoId = await garantirAnoLetivo(escolaId, ano)

  const { data: turma, error } = await admin
    .from('turmas')
    .insert({
      escola_id:     escolaId,
      ano_letivo_id: anoLetivoId,
      nome:     formData.get('nome') as string,
      serie:    formData.get('serie') as string,
      segmento,
      turno:    formData.get('turno') as string,
    })
    .select()
    .single()

  if (error || !turma) return { error: error?.message ?? 'Erro ao criar turma' }

  const disciplinas = await disciplinasDaTurma(escolaId, segmento, ano)

  if (disciplinas.length) {
    await admin.from('turma_disciplinas').insert(
      disciplinas.map(d => ({
        escola_id:     escolaId,
        turma_id:      turma.id,
        disciplina_id: d.id,
        categoria:     d.categoria,
        ativa:         true,
      }))
    )
    await autoAtribuirProfessores(escolaId, turma.id, segmento, disciplinas.map(d => d.id))
  }

  revalidatePath('/dashboard/turmas')
  return { success: true, turma_id: turma.id }
}

// ── Editar dados da turma ─────────────────────────────────────────────────────

export async function editarTurma(formData: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const turmaId = formData.get('turma_id') as string
  const ano = parseInt(formData.get('ano') as string)
  if (!turmaId) return { error: 'Turma não informada' }
  if (!ano || isNaN(ano)) return { error: 'Ano letivo inválido' }

  const anoLetivoId = await garantirAnoLetivo(escolaId, ano)

  const { error } = await admin
    .from('turmas')
    .update({
      ano_letivo_id: anoLetivoId,
      nome:     formData.get('nome') as string,
      serie:    formData.get('serie') as string,
      segmento: formData.get('segmento') as string,
      turno:    formData.get('turno') as string,
    })
    .eq('id', turmaId)
    .eq('escola_id', escolaId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/turmas')
  revalidatePath(`/dashboard/turmas/${turmaId}`)
  return { success: true }
}

// ── Ativar / desativar turma ──────────────────────────────────────────────────

export async function ativarDesativarTurmaForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return

  const turmaId = fd.get('turma_id') as string
  const ativo   = fd.get('ativo') === 'true'
  if (!turmaId) return

  await admin
    .from('turmas')
    .update({ ativo })
    .eq('id', turmaId)
    .eq('escola_id', escolaId)

  revalidatePath('/dashboard/turmas')
}

// ── Excluir turma ─────────────────────────────────────────────────────────────
// Só permite excluir turmas sem alunos matriculados e sem histórico de
// professores — caso contrário, desative-a.

export async function excluirTurmaForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const turmaId = fd.get('turma_id') as string
  if (!turmaId) return { error: 'Turma não informada' }

  const [{ count: nMatriculas }, { count: nVinculosProf }, { count: nVinculosAluno }] = await Promise.all([
    admin.from('matriculas').select('*', { count: 'exact', head: true }).eq('turma_id', turmaId),
    admin.from('vinculos_professor').select('*', { count: 'exact', head: true }).eq('turma_id', turmaId),
    admin.from('vinculos_aluno').select('*', { count: 'exact', head: true }).eq('turma_id', turmaId),
  ])

  if ((nMatriculas ?? 0) > 0 || (nVinculosProf ?? 0) > 0 || (nVinculosAluno ?? 0) > 0) {
    return { error: 'Turma possui alunos ou professores vinculados. Desative-a em vez de excluir.' }
  }

  await admin.from('turma_disciplinas').delete().eq('turma_id', turmaId)
  const { error } = await admin
    .from('turmas')
    .delete()
    .eq('id', turmaId)
    .eq('escola_id', escolaId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/turmas')
  return { success: true }
}

// ── Atribuir o mesmo professor a várias disciplinas de uma vez ────────────────

export async function atribuirProfessorLote(fd: FormData) {
  const professorId = fd.get('professor_id') as string
  const turmaId     = fd.get('turma_id') as string
  const disciplinas = fd.getAll('disciplina_ids') as string[]

  if (!professorId || !turmaId || disciplinas.length === 0) {
    return { error: 'Selecione o professor e ao menos uma disciplina.' }
  }

  for (const disciplinaId of disciplinas) {
    const result = await atribuirProfessor({
      turma_id:      turmaId,
      disciplina_id: disciplinaId,
      professor_id:  professorId,
    })
    // "já atribuído" não interrompe o lote
    if (result && 'error' in result && result.error && !result.error.includes('já está atribuído')) {
      return result
    }
  }

  revalidatePath(`/dashboard/turmas/${turmaId}`)
  return { success: true }
}

// ── Criar turmas em lote (todas as séries do segmento, identificação A) ───────

export async function criarTurmasLote(formData: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const ano      = parseInt(formData.get('ano')      as string)
  const segmento = formData.get('segmento') as string
  const turno    = formData.get('turno')    as string

  if (!ano || isNaN(ano)) return { error: 'Ano letivo inválido' }
  if (!segmento)          return { error: 'Segmento obrigatório' }
  if (!turno)             return { error: 'Turno obrigatório' }

  // Encontra ou cria o ano letivo (mesma lógica de criarTurma)
  let { data: anoLetivo } = await admin
    .from('anos_letivos')
    .select('id')
    .eq('escola_id', escolaId)
    .eq('ano', ano)
    .maybeSingle()

  if (!anoLetivo) {
    const anoAtual = new Date().getFullYear()
    const { data: novoAno } = await admin
      .from('anos_letivos')
      .insert({ escola_id: escolaId, ano, ativo: ano === anoAtual })
      .select('id')
      .single()
    anoLetivo = novoAno
  }

  // Busca séries vigentes do segmento na tabela de referência do sistema
  const dataHoje = new Date().toISOString().split('T')[0]
  const { data: series } = await admin
    .from('segmentos_series')
    .select('serie, ordem')
    .eq('segmento', segmento)
    .lte('vigente_de', dataHoje)
    .or(`vigente_ate.is.null,vigente_ate.gt.${dataHoje}`)
    .order('ordem')

  if (!series?.length) {
    return { error: `Nenhuma série configurada para o segmento "${segmento}"` }
  }

  // Disciplinas da escola (reutilizadas para todas as turmas do lote)
  const { data: disciplinas } = await admin
    .from('disciplinas')
    .select('id, categoria')
    .eq('escola_id', escolaId)
    .eq('ativo', true)

  let criadas = 0
  for (const s of series) {
    const { data: turma, error } = await admin
      .from('turmas')
      .insert({
        escola_id:     escolaId,
        ano_letivo_id: anoLetivo?.id ?? null,
        nome:          'A',
        serie:         s.serie,
        segmento,
        turno,
      })
      .select()
      .single()

    if (error || !turma) continue

    if (disciplinas?.length) {
      await admin.from('turma_disciplinas').insert(
        disciplinas.map(d => ({
          escola_id:     escolaId,
          turma_id:      turma.id,
          disciplina_id: d.id,
          categoria:     d.categoria,
          ativa:         true,
        }))
      )
    }
    criadas++
  }

  revalidatePath('/dashboard/turmas')
  return { success: true, criadas }
}

// ── Atribuir / trocar professor ───────────────────────────────────────────────
//
// Canal pertence à turma+disciplina, não ao professor.
// - Se não há professor: cria vínculo e garante o canal.
// - Se há troca: fecha o vínculo antigo (fim = hoje), remove acesso ao canal,
//   cria novo vínculo e adiciona o novo professor ao canal existente.

export async function atribuirProfessorForm(fd: FormData) {
  return atribuirProfessor({
    turma_id:      fd.get('turma_id') as string,
    disciplina_id: fd.get('disciplina_id') as string,
    professor_id:  fd.get('professor_id') as string,
  })
}

export async function atribuirProfessor(data: {
  turma_id: string
  disciplina_id: string
  professor_id: string
}) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  // Vínculo ativo atual (fim IS NULL)
  const { data: vinculoAtivo } = await admin
    .from('vinculos_professor')
    .select('id, professor_id')
    .eq('turma_id', data.turma_id)
    .eq('disciplina_id', data.disciplina_id)
    .is('fim', null)
    .maybeSingle()

  if (vinculoAtivo?.professor_id === data.professor_id) {
    return { error: 'Este professor já está atribuído a esta disciplina.' }
  }

  if (vinculoAtivo) {
    // Fechar vínculo antigo (registra fim no histórico)
    await admin
      .from('vinculos_professor')
      .update({ ativo: false, fim: hoje() })
      .eq('id', vinculoAtivo.id)

    // Revogar acesso do professor anterior ao canal
    const { data: canal } = await admin
      .from('canais')
      .select('id')
      .eq('escola_id', escolaId)
      .eq('turma_id', data.turma_id)
      .eq('disciplina_id', data.disciplina_id)
      .eq('ativo', true)
      .maybeSingle()

    if (canal) {
      await admin
        .from('canal_participantes')
        .update({ ativo: false })
        .eq('canal_id', canal.id)
        .eq('usuario_id', vinculoAtivo.professor_id)
    }
  }

  // Criar novo vínculo
  await admin.from('vinculos_professor').insert({
    escola_id:     escolaId,
    professor_id:  data.professor_id,
    turma_id:      data.turma_id,
    disciplina_id: data.disciplina_id,
    inicio:        hoje(),
    ativo:         true,
  })

  // Garantir canal (cria se não existir, reutiliza se existir)
  const canalId = await garantirCanal(escolaId, data.turma_id, data.disciplina_id, data.professor_id)

  if (canalId && vinculoAtivo) {
    // Troca: reativar ou inserir o novo professor no canal existente
    await admin.from('canal_participantes').upsert(
      { canal_id: canalId, usuario_id: data.professor_id, papel: 'admin', ativo: true },
      { onConflict: 'canal_id,usuario_id' }
    )
  }

  revalidatePath(`/dashboard/turmas/${data.turma_id}`)
  return { success: true }
}

// ── Ativar / desativar disciplina na turma ────────────────────────────────────
// "Não se aplica" = ativa: false. Não remove histórico nem canal.

export async function ativarDesativarDisciplina(
  turmaDisciplinaId: string,
  turmaId: string,
  ativa: boolean
) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  // Valida que a turma pertence à escola do usuário
  const { data: turma } = await admin
    .from('turmas')
    .select('id')
    .eq('id', turmaId)
    .eq('escola_id', escolaId)
    .maybeSingle()

  if (!turma) return { error: 'Turma não encontrada' }

  await admin
    .from('turma_disciplinas')
    .update({ ativa })
    .eq('id', turmaDisciplinaId)
    .eq('turma_id', turmaId)

  revalidatePath(`/dashboard/turmas/${turmaId}`)
  return { success: true }
}

// ── Vincular aluno a turma ────────────────────────────────────────────────────
// Adiciona o aluno e seus responsáveis a todos os canais ativos da turma.

export async function vincularAluno(data: {
  turma_id: string
  aluno_id: string
  numero?: number
}) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const { data: existente } = await admin
    .from('vinculos_aluno')
    .select('id')
    .eq('aluno_id', data.aluno_id)
    .eq('turma_id', data.turma_id)
    .maybeSingle()

  if (existente) return { error: 'Aluno já está nesta turma.' }

  const { error } = await admin.from('vinculos_aluno').insert({
    escola_id: escolaId,
    aluno_id:  data.aluno_id,
    turma_id:  data.turma_id,
    numero:    data.numero ?? null,
  })
  if (error) return { error: error.message }

  // Adicionar aluno a todos os canais ativos da turma
  const { data: canais } = await admin
    .from('canais')
    .select('id')
    .eq('turma_id', data.turma_id)
    .eq('ativo', true)

  if (canais?.length) {
    await admin.from('canal_participantes').upsert(
      canais.map(c => ({ canal_id: c.id, usuario_id: data.aluno_id, papel: 'membro', ativo: true })),
      { onConflict: 'canal_id,usuario_id' }
    )

    const { data: responsaveis } = await admin
      .from('vinculos_responsavel')
      .select('responsavel_id')
      .eq('aluno_id', data.aluno_id)

    if (responsaveis?.length) {
      await admin.from('canal_participantes').upsert(
        responsaveis.flatMap(r =>
          canais.map(c => ({ canal_id: c.id, usuario_id: r.responsavel_id, papel: 'membro', ativo: true }))
        ),
        { onConflict: 'canal_id,usuario_id' }
      )
    }
  }

  revalidatePath(`/dashboard/turmas/${data.turma_id}`)
  return { success: true }
}

// ── Alunos da turma via matrícula ─────────────────────────────────────────────
// A matrícula (aluno × ano letivo) é o vínculo oficial do aluno com a turma —
// o UNIQUE(aluno_id, ano_letivo_id) garante que um aluno só está em uma turma
// por ano. Se o aluno tem conta no app (perfil_id), o acesso aos canais da
// turma é sincronizado.

export async function adicionarAlunoTurmaForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const turmaId = fd.get('turma_id') as string
  const alunoId = fd.get('aluno_id') as string
  if (!turmaId || !alunoId) return { error: 'Dados incompletos' }

  const { data: turma } = await admin
    .from('turmas')
    .select('id, ano_letivo_id, serie, segmento')
    .eq('id', turmaId)
    .eq('escola_id', escolaId)
    .single()

  if (!turma?.ano_letivo_id) return { error: 'Turma sem ano letivo definido' }

  const { data: matricula } = await admin
    .from('matriculas')
    .select('id, turma_id')
    .eq('aluno_id', alunoId)
    .eq('ano_letivo_id', turma.ano_letivo_id)
    .maybeSingle()

  if (matricula?.turma_id && matricula.turma_id !== turmaId) {
    return { error: 'Este aluno já está em outra turma neste ano letivo.' }
  }
  if (matricula?.turma_id === turmaId) {
    return { error: 'Este aluno já está nesta turma.' }
  }

  if (matricula) {
    const { error } = await admin
      .from('matriculas')
      .update({ turma_id: turmaId, serie: turma.serie, segmento: turma.segmento })
      .eq('id', matricula.id)
    if (error) return { error: error.message }
  } else {
    // Aluno ainda sem matrícula no ano: cria registro pendente (valores serão
    // preenchidos na tela do aluno)
    const { error } = await admin.from('matriculas').insert({
      escola_id:      escolaId,
      aluno_id:       alunoId,
      ano_letivo_id:  turma.ano_letivo_id,
      turma_id:       turmaId,
      serie:          turma.serie,
      segmento:       turma.segmento,
      valor_cheio:    0,
      valor_liquido:  0,
      status:         'pendente',
    })
    if (error) return { error: error.message }
  }

  // Sincroniza acesso no app (se o aluno tem conta)
  const { data: aluno } = await admin
    .from('alunos')
    .select('perfil_id')
    .eq('id', alunoId)
    .single()

  if (aluno?.perfil_id) {
    await admin.from('vinculos_aluno').upsert(
      { escola_id: escolaId, aluno_id: aluno.perfil_id, turma_id: turmaId, ativo: true },
      { onConflict: 'aluno_id,turma_id' }
    )

    const { data: canais } = await admin
      .from('canais')
      .select('id')
      .eq('turma_id', turmaId)
      .eq('ativo', true)

    if (canais?.length) {
      await admin.from('canal_participantes').upsert(
        canais.map(c => ({ canal_id: c.id, usuario_id: aluno.perfil_id, papel: 'membro', ativo: true })),
        { onConflict: 'canal_id,usuario_id' }
      )
    }
  }

  revalidatePath(`/dashboard/turmas/${turmaId}`)
  return { success: true }
}

export async function removerAlunoTurmaForm(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const matriculaId = fd.get('matricula_id') as string
  const turmaId     = fd.get('turma_id')     as string
  if (!matriculaId || !turmaId) return { error: 'Dados incompletos' }

  const { data: matricula } = await admin
    .from('matriculas')
    .select('id, aluno_id')
    .eq('id', matriculaId)
    .eq('escola_id', escolaId)
    .single()

  if (!matricula) return { error: 'Matrícula não encontrada' }

  await admin.from('matriculas').update({ turma_id: null }).eq('id', matriculaId)

  // Revoga acesso no app (se o aluno tem conta)
  const { data: aluno } = await admin
    .from('alunos')
    .select('perfil_id')
    .eq('id', matricula.aluno_id)
    .single()

  if (aluno?.perfil_id) {
    const { data: vinculo } = await admin
      .from('vinculos_aluno')
      .select('id')
      .eq('aluno_id', aluno.perfil_id)
      .eq('turma_id', turmaId)
      .maybeSingle()
    if (vinculo) await desvincularAluno(vinculo.id, turmaId)
  }

  revalidatePath(`/dashboard/turmas/${turmaId}`)
  return { success: true }
}

// ── Desvincular aluno ─────────────────────────────────────────────────────────
// Remove acesso do aluno e de seus responsáveis aos canais da turma.
// Responsável só perde acesso se não tiver outros filhos ainda ativos na turma.
// Mensagens históricas são preservadas.

export async function desvincularAluno(vinculoId: string, turmaId: string) {
  const admin = createAdminClient()

  const { data: vinculo } = await admin
    .from('vinculos_aluno')
    .select('aluno_id, escola_id')
    .eq('id', vinculoId)
    .maybeSingle()

  if (!vinculo) return { error: 'Vínculo não encontrado' }

  await admin.from('vinculos_aluno').update({ ativo: false }).eq('id', vinculoId)

  const { data: canais } = await admin
    .from('canais')
    .select('id')
    .eq('turma_id', turmaId)
    .eq('ativo', true)

  if (!canais?.length) {
    revalidatePath(`/dashboard/turmas/${turmaId}`)
    return { success: true }
  }

  const canalIds = canais.map(c => c.id)

  await admin
    .from('canal_participantes')
    .update({ ativo: false })
    .in('canal_id', canalIds)
    .eq('usuario_id', vinculo.aluno_id)

  // Remover responsáveis apenas se não tiverem outros filhos na turma
  const { data: responsaveis } = await admin
    .from('vinculos_responsavel')
    .select('responsavel_id')
    .eq('aluno_id', vinculo.aluno_id)

  if (responsaveis?.length) {
    for (const resp of responsaveis) {
      const { data: irmaos } = await admin
        .from('vinculos_responsavel')
        .select('aluno_id')
        .eq('responsavel_id', resp.responsavel_id)
        .neq('aluno_id', vinculo.aluno_id)

      const irmaoIds = irmaos?.map(i => i.aluno_id) ?? []
      let temIrmaoNaTurma = false

      if (irmaoIds.length > 0) {
        const { count } = await admin
          .from('vinculos_aluno')
          .select('*', { count: 'exact', head: true })
          .eq('turma_id', turmaId)
          .eq('ativo', true)
          .in('aluno_id', irmaoIds)
        temIrmaoNaTurma = (count ?? 0) > 0
      }

      if (!temIrmaoNaTurma) {
        await admin
          .from('canal_participantes')
          .update({ ativo: false })
          .in('canal_id', canalIds)
          .eq('usuario_id', resp.responsavel_id)
      }
    }
  }

  revalidatePath(`/dashboard/turmas/${turmaId}`)
  return { success: true }
}
