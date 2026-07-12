import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import {
  atribuirProfessorLote,
  adicionarAlunoTurmaForm,
  removerAlunoTurmaForm,
} from '@/modules/turmas/actions'
import { SEGMENTOS_EDUCACIONAIS, TURNOS_ESCOLA_CONFIG } from '@/lib/constants'
import { iniciaisNome, disciplinaVigenteNoAno } from '@/lib/utils'
import { TurmaDadosCard } from './TurmaDadosCard'
import { DisciplinasTurmaClient } from './DisciplinasTurmaClient'
import type { SerieSegmento } from '../TurmasClient'
import Link from 'next/link'

export default async function TurmaDetailPage({ params }: { params: { id: string } }) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis').select('escola_id, perfil').eq('id', user.id).single()

  if (!perfil || !['diretor', 'coordenador', 'secretaria'].includes(perfil.perfil)) {
    redirect('/dashboard')
  }

  const escolaId = perfil.escola_id

  // Buscar turma com ano letivo
  const { data: turma } = await admin
    .from('turmas')
    .select('*, ano_letivo:anos_letivos(ano)')
    .eq('id', params.id)
    .eq('escola_id', escolaId)
    .single()

  if (!turma) notFound()

  const anoLetivo: number | null = (turma as any).ano_letivo?.ano ?? null

  // Disciplinas aplicáveis: do segmento da turma e vigentes no ano
  function disciplinaAplicavel(d: { segmentos?: string[] | null; periodos_vigencia?: { inicio: string; fim: string | null }[] | null }) {
    const segs = d.segmentos ?? []
    const segmentoOk = segs.length === 0 || segs.includes(turma.segmento)
    const anoOk = anoLetivo === null || disciplinaVigenteNoAno(d.periodos_vigencia, anoLetivo)
    return segmentoOk && anoOk
  }

  // Inicializar turma_disciplinas se necessário (turmas criadas antes da migration 002)
  let { data: turmaDisciplinas } = await admin
    .from('turma_disciplinas')
    .select('id, ativa, categoria, disciplina_id, disciplina:disciplinas(id, nome, segmentos, periodos_vigencia)')
    .eq('turma_id', params.id)
    .order('categoria')

  if (!turmaDisciplinas?.length) {
    const { data: disciplinasEscola } = await admin
      .from('disciplinas')
      .select('id, categoria, segmentos, periodos_vigencia')
      .eq('escola_id', escolaId)
      .eq('ativo', true)

    const aplicaveis = (disciplinasEscola ?? []).filter(d => disciplinaAplicavel(d as any))

    if (aplicaveis.length) {
      await admin.from('turma_disciplinas').upsert(
        aplicaveis.map(d => ({
          escola_id:     escolaId,
          turma_id:      params.id,
          disciplina_id: d.id,
          categoria:     d.categoria,
          ativa:         true,
        })),
        { onConflict: 'turma_id,disciplina_id', ignoreDuplicates: true }
      )
      const { data: refreshed } = await admin
        .from('turma_disciplinas')
        .select('id, ativa, categoria, disciplina_id, disciplina:disciplinas(id, nome, segmentos, periodos_vigencia)')
        .eq('turma_id', params.id)
        .order('categoria')
      turmaDisciplinas = refreshed ?? []
    }
  }

  // Mostrar somente as disciplinas vigentes para o ano e do segmento da turma
  const disciplinasVisiveis = (turmaDisciplinas ?? []).filter(td =>
    td && disciplinaAplicavel((td.disciplina as any) ?? {})
  )

  // Todos os vínculos de professor desta turma (ativos e históricos)
  const { data: vinculos } = await admin
    .from('vinculos_professor')
    .select('id, professor_id, disciplina_id, inicio, fim, professor:perfis(id, nome)')
    .eq('turma_id', params.id)
    .order('inicio', { ascending: false })

  type Vinculo = NonNullable<typeof vinculos>[number]
  const vinculosPorDisc = (vinculos ?? []).reduce<Record<string, Vinculo[]>>((acc, v) => {
    if (!acc[v.disciplina_id]) acc[v.disciplina_id] = []
    acc[v.disciplina_id].push(v)
    return acc
  }, {})

  const hoje = new Date().toISOString().split('T')[0]

  // Alunos da turma (via matrícula) + alunos disponíveis + professores + séries
  const [
    { data: matriculasTurma },
    { data: todosProfs },
    { data: habilitacoes },
    { data: alunosEscola },
    { data: matriculasAno },
    { data: seriesRaw },
    { data: escola },
  ] = await Promise.all([
    admin
      .from('matriculas')
      .select('id, status, aluno:alunos(id, nome, matricula, foto_url)')
      .eq('turma_id', params.id)
      .neq('status', 'rescindido'),
    admin
      .from('perfis')
      .select('id, nome, turnos_disponibilidade')
      .eq('escola_id', escolaId)
      .eq('perfil', 'professor')
      .eq('ativo', true)
      .order('nome'),
    admin
      .from('professor_disciplinas')
      .select('professor_id, disciplina_id, segmento')
      .eq('escola_id', escolaId),
    admin
      .from('alunos')
      .select('id, nome, matricula')
      .eq('escola_id', escolaId)
      .eq('ativo', true)
      .order('nome'),
    turma.ano_letivo_id
      ? admin
          .from('matriculas')
          .select('aluno_id, turma_id')
          .eq('ano_letivo_id', turma.ano_letivo_id)
      : Promise.resolve({ data: [] as { aluno_id: string; turma_id: string | null }[] }),
    admin
      .from('segmentos_series')
      .select('segmento, serie, ordem')
      .lte('vigente_de', hoje)
      .or(`vigente_ate.is.null,vigente_ate.gt.${hoje}`)
      .order('ordem'),
    admin
      .from('escolas')
      .select('segmentos')
      .eq('id', escolaId)
      .single(),
  ])

  const alunosTurma = (matriculasTurma ?? [])
    .filter(m => m.aluno)
    .sort((a, b) => ((a.aluno as any).nome as string).localeCompare((b.aluno as any).nome))

  // Disponíveis: alunos ativos sem turma neste ano (sem matrícula ou matrícula sem turma)
  const alunosComTurma = new Set(
    (matriculasAno ?? []).filter(m => m.turma_id).map(m => m.aluno_id)
  )
  const alunosDisponiveis = (alunosEscola ?? []).filter(a => !alunosComTurma.has(a.id))

  const series = (seriesRaw ?? []) as SerieSegmento[]
  const segmentosEscola = (escola?.segmentos ?? []) as string[]
  const segmentos = segmentosEscola.length > 0 ? segmentosEscola : [...SEGMENTOS_EDUCACIONAIS]

  const disciplinasAtivas = disciplinasVisiveis.filter(td => td?.ativa)

  // Professores elegíveis por disciplina: habilitados (professor_disciplinas)
  // para a disciplina no segmento da turma e com disponibilidade no turno da turma.
  // turnos_disponibilidade grava o slug (ex.: "vespertino"), enquanto turmas.turno
  // grava o rótulo (ex.: "Vespertino") — normaliza para comparar corretamente.
  const TURNO_SLUG_PARA_LABEL: Record<string, string> = Object.fromEntries(
    TURNOS_ESCOLA_CONFIG.map(t => [t.slug, t.label])
  )
  const professoresPorDisciplina: Record<string, { id: string; nome: string }[]> = {}
  for (const td of disciplinasVisiveis) {
    if (!td) continue
    professoresPorDisciplina[td.disciplina_id] = (todosProfs ?? []).filter(p => {
      const habilitado = (habilitacoes ?? []).some(h =>
        h.professor_id === p.id &&
        h.disciplina_id === td.disciplina_id &&
        (h.segmento === turma.segmento || h.segmento === '')
      )
      if (!habilitado) return false
      const turnos = ((p as any).turnos_disponibilidade ?? []) as string[]
      return turnos.some(t => (TURNO_SLUG_PARA_LABEL[t] ?? t) === turma.turno)
    }).map(p => ({ id: p.id, nome: p.nome }))
  }

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div className="flex items-center gap-3">
          <Link href="/dashboard/turmas" className="text-gray-400 hover:text-gray-600">
            <i className="ti ti-arrow-left text-lg" aria-hidden="true" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-medium text-gray-900">
                {turma.serie}
                <span className="text-gray-300 mx-1.5">·</span>
                {turma.nome}
              </h1>
              {anoLetivo && (
                <span className="badge badge-gray">{anoLetivo}</span>
              )}
              {!turma.ativo && <span className="badge badge-gray">Inativa</span>}
            </div>
            <p className="text-sm text-gray-400 mt-0.5">
              {turma.segmento} · {turma.turno}
            </p>
          </div>
        </div>
      </div>

      <div className="page-body space-y-8">

        {/* ── Dados da turma ────────────────────────────────────────────── */}
        <TurmaDadosCard
          turma={{
            id:       turma.id,
            nome:     turma.nome,
            serie:    turma.serie,
            segmento: turma.segmento,
            turno:    turma.turno,
            ano:      anoLetivo,
          }}
          series={series}
          segmentos={segmentos}
        />

        {/* ── Disciplinas ───────────────────────────────────────────────── */}
        <section>
          <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-2">
            Disciplinas
          </h2>
          <p className="text-xs text-gray-400 mb-4">
            Somente disciplinas do segmento {turma.segmento}{anoLetivo ? ` vigentes em ${anoLetivo}` : ''}.
          </p>

          {/* Atribuir o mesmo professor a várias disciplinas de uma vez */}
          {disciplinasAtivas.length > 0 && (todosProfs?.length ?? 0) > 0 && (
            <details className="card p-4 mb-4">
              <summary className="text-sm text-elos-600 cursor-pointer hover:text-elos-400 list-none flex items-center gap-1.5">
                <i className="ti ti-users-plus text-base" aria-hidden="true" />
                Atribuir professor a várias disciplinas
              </summary>
              <form action={atribuirProfessorLote as any} className="mt-4 space-y-3">
                <input type="hidden" name="turma_id" value={params.id} />
                <select name="professor_id" className="input" required>
                  <option value="">Selecionar professor…</option>
                  {(todosProfs ?? []).map(p => (
                    <option key={p.id} value={p.id}>{p.nome}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {disciplinasAtivas.map(td => td && (
                    <label
                      key={td.id}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 hover:border-elos-200 cursor-pointer transition-colors has-[:checked]:border-elos-400 has-[:checked]:bg-elos-50"
                    >
                      <input type="checkbox" name="disciplina_ids" value={td.disciplina_id} className="accent-elos-400" />
                      <span className="text-sm text-gray-700">{(td.disciplina as any)?.nome}</span>
                    </label>
                  ))}
                </div>
                <button type="submit" className="btn-secondary btn-sm">
                  <i className="ti ti-check" aria-hidden="true" />
                  Atribuir às selecionadas
                </button>
              </form>
            </details>
          )}

          {disciplinasVisiveis.length > 0 ? (
            <DisciplinasTurmaClient
              turmaId={params.id}
              turno={turma.turno}
              disciplinas={disciplinasVisiveis.filter(Boolean).map(td => ({
                id:            td!.id,
                disciplinaId:  td!.disciplina_id,
                nome:          (td!.disciplina as any)?.nome ?? '—',
                categoria:     td!.categoria || 'obrigatoria',
                ativa:         td!.ativa,
              }))}
              vinculosPorDisc={vinculosPorDisc as any}
              professoresPorDisciplina={professoresPorDisciplina}
            />
          ) : (
            <div className="card p-8 text-center text-sm text-gray-400">
              Nenhuma disciplina do segmento {turma.segmento}
              {anoLetivo ? ` vigente em ${anoLetivo}` : ''}. Configure em{' '}
              <Link href="/dashboard/disciplinas" className="text-elos-400 hover:underline">
                Disciplinas
              </Link>
              .
            </div>
          )}
        </section>

        {/* ── Alunos (via matrícula) ─────────────────────────────────────── */}
        <section>
          <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-2">
            Alunos · {alunosTurma.length}
          </h2>
          <p className="text-xs text-gray-400 mb-3">
            Um aluno só pode estar em uma turma por ano letivo.
          </p>

          {alunosTurma.length > 0 && (
            <div className="card divide-y divide-gray-50 mb-4">
              {alunosTurma.map(m => {
                const aluno = m.aluno as any
                return (
                  <div key={m.id} className="flex items-center gap-4 px-5 py-3">
                    {aluno.foto_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={aluno.foto_url} alt="" className="w-9 h-9 rounded-full object-cover flex-shrink-0" />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-elos-50 flex items-center justify-center text-sm font-medium text-elos-600 flex-shrink-0">
                        {iniciaisNome(aluno.nome ?? '?')}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        <Link href={`/dashboard/alunos/${aluno.id}`} className="hover:text-elos-600">
                          {aluno.nome}
                        </Link>
                      </p>
                      <p className="text-xs text-gray-400 truncate">
                        Matrícula {aluno.matricula}
                        {m.status === 'pendente' && ' · matrícula pendente'}
                      </p>
                    </div>
                    <form action={removerAlunoTurmaForm as any}>
                      <input type="hidden" name="matricula_id" value={m.id} />
                      <input type="hidden" name="turma_id" value={params.id} />
                      <button type="submit" className="btn-ghost btn-sm text-gray-400 hover:text-red-500" title="Remover da turma">
                        <i className="ti ti-unlink" aria-hidden="true" />
                      </button>
                    </form>
                  </div>
                )
              })}
            </div>
          )}

          {alunosDisponiveis.length > 0 ? (
            <div className="card p-4">
              <form action={adicionarAlunoTurmaForm as any} className="flex flex-col sm:flex-row gap-3">
                <input type="hidden" name="turma_id" value={params.id} />
                <select name="aluno_id" className="input flex-1" required>
                  <option value="">Selecionar aluno…</option>
                  {alunosDisponiveis.map(a => (
                    <option key={a.id} value={a.id}>{a.nome} — {a.matricula}</option>
                  ))}
                </select>
                <button type="submit" className="btn-secondary whitespace-nowrap">
                  <i className="ti ti-plus" aria-hidden="true" />
                  Adicionar
                </button>
              </form>
            </div>
          ) : (
            <p className="text-xs text-gray-400 mt-2">
              {alunosTurma.length === 0
                ? <>Nenhum aluno disponível. Cadastre alunos em <Link href="/dashboard/alunos" className="text-elos-400 hover:underline">Alunos</Link>.</>
                : 'Todos os alunos da escola já estão em turmas neste ano.'}
            </p>
          )}
        </section>

      </div>
    </div>
  )
}
