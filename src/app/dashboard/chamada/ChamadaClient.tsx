'use client'

import { useState, useTransition } from 'react'
import { iniciaisNome } from '@/lib/utils'
import { buscarAlunosTurma, buscarChamadaHoje, salvarChamadaForm } from '@/modules/chamada/actions'

// ── Types ─────────────────────────────────────────────────────────────────────

type Aluno = { id: string; nome: string; avatar_url: string | null; numero: number | null }

type Vinculo = {
  id: string
  turma: { id: string; nome: string; serie: string; segmento: string; turno: string }
  disciplina: { id: string; nome: string; categoria: string }
}

type ChamadaStatus = { id: string; turma_id: string; disciplina_id: string; status: string }

type View =
  | { tipo: 'lista' }
  | { tipo: 'chamada'; vinculo: Vinculo; alunos: Aluno[]; presencasIniciais: Record<string, boolean> }

// ── Helpers visuais ───────────────────────────────────────────────────────────

function formatarData(iso: string) {
  const [ano, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${ano}`
}

function hoje() {
  return new Date().toISOString().split('T')[0]
}

function AvatarCircle({ nome, url }: { nome: string; url: string | null }) {
  if (url) return <img src={url} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
  return (
    <div className="w-9 h-9 rounded-full bg-elos-100 flex items-center justify-center text-xs text-elos-600 shrink-0 font-medium">
      {iniciaisNome(nome)}
    </div>
  )
}

// ── Card de turma na lista ────────────────────────────────────────────────────

function TurmaCard({
  vinculo,
  chamada,
  onClick,
  loading,
}: {
  vinculo: Vinculo
  chamada?: ChamadaStatus
  onClick: () => void
  loading: boolean
}) {
  const feita = chamada?.status === 'fechada'
  const aberta = chamada?.status === 'aberta'

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="w-full card card-hover text-left px-5 py-4 flex items-center gap-4"
    >
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${feita ? 'bg-elos-50' : 'bg-amber-50'}`}>
        <i className={`ti ${feita ? 'ti-circle-check' : 'ti-list-check'} text-xl ${feita ? 'text-elos-400' : 'text-amber-400'}`} />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-medium text-gray-800">{vinculo.turma.nome}</p>
          <span className="badge badge-blue text-xs">{vinculo.disciplina.nome}</span>
        </div>
        <p className="text-xs text-gray-400 mt-0.5">
          {vinculo.turma.serie} · {vinculo.turma.turno}
        </p>
      </div>

      <div className="shrink-0 text-right">
        {feita ? (
          <span className="badge badge-green text-xs">Feita</span>
        ) : aberta ? (
          <span className="badge badge-amber text-xs">Em aberto</span>
        ) : (
          <span className="badge badge-gray text-xs">Pendente</span>
        )}
      </div>

      <i className="ti ti-chevron-right text-gray-300 text-sm shrink-0" />
    </button>
  )
}

// ── Formulário de chamada ─────────────────────────────────────────────────────

function FormularioChamada({
  vinculo,
  alunos,
  presencasIniciais,
  onVoltar,
  onSalvo,
}: {
  vinculo: Vinculo
  alunos: Aluno[]
  presencasIniciais: Record<string, boolean>
  onVoltar: () => void
  onSalvo: () => void
}) {
  const [presencas, setPresencas] = useState<Record<string, boolean>>(() => {
    const mapa: Record<string, boolean> = {}
    for (const a of alunos) mapa[a.id] = presencasIniciais[a.id] ?? true
    return mapa
  })
  const [isPending, startTransition] = useTransition()
  const [erro, setErro] = useState<string | null>(null)

  const presentes = Object.values(presencas).filter(Boolean).length
  const ausentes  = alunos.length - presentes

  function toggle(alunoId: string) {
    setPresencas(prev => ({ ...prev, [alunoId]: !prev[alunoId] }))
  }

  function marcarTodos(presente: boolean) {
    const mapa: Record<string, boolean> = {}
    for (const a of alunos) mapa[a.id] = presente
    setPresencas(mapa)
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErro(null)
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      const result = await salvarChamadaForm(fd) as any
      if (result?.error) { setErro(result.error); return }
      onSalvo()
    })
  }

  return (
    <div>
      {/* Cabeçalho */}
      <div className="page-header">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onVoltar} className="p-2 -ml-1 text-gray-400 hover:text-gray-600 rounded-lg">
            <i className="ti ti-arrow-left text-lg" />
          </button>
          <div>
            <h1 className="text-xl font-medium text-gray-900">
              {vinculo.turma.nome} · {vinculo.disciplina.nome}
            </h1>
            <p className="text-sm text-gray-400 mt-0.5">
              Chamada de {formatarData(hoje())} · {vinculo.turma.serie}
            </p>
          </div>
        </div>
      </div>

      <div className="page-body space-y-4">
        {/* Resumo + ações rápidas */}
        <div className="flex items-center justify-between">
          <div className="flex gap-4 text-sm">
            <span className="text-elos-600 font-medium">{presentes} presentes</span>
            <span className="text-gray-400">·</span>
            <span className="text-red-500 font-medium">{ausentes} ausentes</span>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => marcarTodos(true)}
              className="text-xs text-elos-600 hover:text-elos-400 font-medium px-3 py-1.5 rounded-lg border border-elos-200 hover:border-elos-100 transition-colors">
              Todos presentes
            </button>
            <button type="button" onClick={() => marcarTodos(false)}
              className="text-xs text-gray-600 hover:text-gray-800 font-medium px-3 py-1.5 rounded-lg border border-gray-200 hover:border-gray-300 transition-colors">
              Todos ausentes
            </button>
          </div>
        </div>

        {/* Lista de alunos */}
        <form onSubmit={handleSubmit}>
          <input type="hidden" name="turma_id"      value={vinculo.turma.id} />
          <input type="hidden" name="disciplina_id" value={vinculo.disciplina.id} />
          <input type="hidden" name="data"          value={hoje()} />

          {/* Injeta uma entrada oculta por aluno */}
          {alunos.map(a => (
            <input key={a.id} type="hidden" name={`presenca_${a.id}`} value={presencas[a.id] ? 'true' : 'false'} />
          ))}

          <div className="card overflow-hidden mb-4">
            {alunos.length === 0 ? (
              <div className="py-12 text-center">
                <i className="ti ti-users-group text-3xl text-gray-200 block mb-2" />
                <p className="text-sm text-gray-400">Nenhum aluno nesta turma.</p>
              </div>
            ) : alunos.map((a, idx) => {
              const presente = presencas[a.id] ?? true
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => toggle(a.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 transition-colors border-b border-gray-50 last:border-0 ${presente ? 'hover:bg-gray-50' : 'bg-red-50 hover:bg-red-100'}`}
                >
                  <span className="text-xs text-gray-300 w-5 text-right shrink-0">
                    {a.numero ?? idx + 1}
                  </span>
                  <AvatarCircle nome={a.nome} url={a.avatar_url} />
                  <p className={`flex-1 text-sm text-left ${presente ? 'text-gray-800' : 'text-red-700'}`}>
                    {a.nome}
                  </p>
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${presente ? 'bg-elos-100' : 'bg-red-200'}`}>
                    <i className={`ti ${presente ? 'ti-check' : 'ti-x'} text-xs ${presente ? 'text-elos-600' : 'text-red-600'}`} />
                  </div>
                </button>
              )
            })}
          </div>

          {erro && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-100 px-3 py-2.5 mb-4">
              <i className="ti ti-alert-circle text-sm text-red-500 mt-0.5 shrink-0" />
              <p className="text-sm text-red-700">{erro}</p>
            </div>
          )}

          <button type="submit" disabled={isPending || alunos.length === 0} className="btn-primary w-full">
            <i className="ti ti-device-floppy text-sm" />
            {isPending ? 'Salvando…' : 'Salvar chamada'}
          </button>
        </form>
      </div>
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────

export function ChamadaClient({
  vinculos,
  chamadas,
}: {
  vinculos: Vinculo[]
  chamadas: ChamadaStatus[]
}) {
  const [view, setView]         = useState<View>({ tipo: 'lista' })
  const [loadingId, setLoadingId] = useState<string | null>(null)

  const chamadasMap = Object.fromEntries(
    chamadas.map(c => [`${c.turma_id}::${c.disciplina_id}`, c])
  )

  async function abrirChamada(vinculo: Vinculo) {
    const key = `${vinculo.turma.id}::${vinculo.disciplina.id}`
    setLoadingId(key)

    const [alunos, chamadaExistente] = await Promise.all([
      buscarAlunosTurma(vinculo.turma.id),
      buscarChamadaHoje(vinculo.turma.id, vinculo.disciplina.id),
    ])

    const presencasIniciais: Record<string, boolean> = {}
    if (chamadaExistente) {
      for (const p of chamadaExistente.presencas) {
        presencasIniciais[p.aluno_id] = p.presente
      }
    }

    setLoadingId(null)
    setView({ tipo: 'chamada', vinculo, alunos, presencasIniciais })
  }

  if (view.tipo === 'chamada') {
    return (
      <FormularioChamada
        vinculo={view.vinculo}
        alunos={view.alunos}
        presencasIniciais={view.presencasIniciais}
        onVoltar={() => setView({ tipo: 'lista' })}
        onSalvo={() => setView({ tipo: 'lista' })}
      />
    )
  }

  // ── Vista: lista de turmas ────────────────────────────────────────────────

  const feitas  = vinculos.filter(v => chamadasMap[`${v.turma.id}::${v.disciplina.id}`]?.status === 'fechada').length
  const total   = vinculos.length

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Chamada</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {formatarData(hoje())} · {feitas}/{total} turma{total !== 1 ? 's' : ''} registrada{total !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      <div className="page-body space-y-3">
        {vinculos.length === 0 ? (
          <div className="card py-16 text-center">
            <i className="ti ti-list-check text-4xl text-gray-200 block mb-3" />
            <p className="text-sm text-gray-500 font-medium">Você não tem turmas atribuídas.</p>
            <p className="text-xs text-gray-400 mt-1">
              Peça ao coordenador para vincular você a uma turma e disciplina.
            </p>
          </div>
        ) : (
          <>
            {/* Pendentes primeiro */}
            {vinculos
              .filter(v => chamadasMap[`${v.turma.id}::${v.disciplina.id}`]?.status !== 'fechada')
              .map(v => {
                const key = `${v.turma.id}::${v.disciplina.id}`
                return (
                  <TurmaCard
                    key={v.id}
                    vinculo={v}
                    chamada={chamadasMap[key]}
                    onClick={() => abrirChamada(v)}
                    loading={loadingId === key}
                  />
                )
              })
            }

            {/* Já feitas */}
            {vinculos
              .filter(v => chamadasMap[`${v.turma.id}::${v.disciplina.id}`]?.status === 'fechada')
              .map(v => {
                const key = `${v.turma.id}::${v.disciplina.id}`
                return (
                  <TurmaCard
                    key={v.id}
                    vinculo={v}
                    chamada={chamadasMap[key]}
                    onClick={() => abrirChamada(v)}
                    loading={loadingId === key}
                  />
                )
              })
            }
          </>
        )}
      </div>
    </div>
  )
}
