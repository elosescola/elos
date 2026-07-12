'use client'

import { useMemo, useState, useTransition } from 'react'
import { atribuirProfessorForm, ativarDesativarDisciplina } from '@/modules/turmas/actions'

// ── Types ─────────────────────────────────────────────────────────────────────

type Vinculo = {
  id: string
  professor_id: string
  disciplina_id: string
  inicio: string
  fim: string | null
  professor: { id: string; nome: string } | null
}

type Disciplina = {
  id:           string  // id da linha em turma_disciplinas
  disciplinaId: string
  nome:         string
  categoria:    string
  ativa:        boolean
}

type ProfessorOpcao = { id: string; nome: string }

type Sheet =
  | null
  | { tipo: 'alterar';   discId: string }
  | { tipo: 'historico'; discId: string }

const ORDEM_CATEGORIA = ['obrigatoria', 'complementar', 'extra', 'eletiva'] as const
const LABEL_CATEGORIA: Record<string, string> = {
  obrigatoria:  'Obrigatórias',
  complementar: 'Complementares',
  extra:        'Extras',
  eletiva:      'Eletivas',
}

function formatarData(iso: string | null) {
  if (!iso) return '—'
  const [ano, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${ano}`
}

// ── Sheet genérico (mesmo padrão visual da tela de Setores) ───────────────────

function Sheet({ title, subtitle, icone, onClose, erro, children }: {
  title: string; subtitle: string; icone: string; onClose: () => void; erro?: string | null; children: React.ReactNode
}) {
  return (
    <>
      <div className="fixed inset-0 bg-black/30 z-40" onClick={onClose} />
      <div className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-2xl shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 bg-gray-200 rounded-full" />
        </div>
        <div className="px-6 pb-8 space-y-5">
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-elos-50 flex items-center justify-center">
                <i className={`ti ${icone} text-base text-elos-400`} />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-800">{title}</p>
                <p className="text-xs text-gray-400">{subtitle}</p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg">
              <i className="ti ti-x text-base" />
            </button>
          </div>
          {erro && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-100 px-3 py-2.5">
              <i className="ti ti-alert-circle text-sm text-red-500 mt-0.5 shrink-0" />
              <p className="text-sm text-red-700">{erro}</p>
            </div>
          )}
          {children}
        </div>
      </div>
    </>
  )
}

// ── Linha de disciplina ─────────────────────────────────────────────────────

function DisciplinaRow({ td, ativo, temHistorico, onAlterar, onHistorico, onAlternarAtiva }: {
  td: Disciplina
  ativo?: Vinculo
  temHistorico: boolean
  onAlterar: () => void
  onHistorico: () => void
  onAlternarAtiva: () => void
}) {
  if (!td.ativa) {
    return (
      <div className="flex items-center gap-4 px-4 py-3 opacity-50">
        <div className="flex-1 min-w-0">
          <p className="text-sm text-gray-500 line-through">{td.nome}</p>
          <span className="badge badge-gray text-[10px]">Não se aplica</span>
        </div>
        <button type="button" onClick={onAlternarAtiva} className="btn-ghost btn-sm text-xs text-gray-400 hover:text-elos-600 shrink-0">
          <i className="ti ti-restore" aria-hidden="true" />
          Reativar
        </button>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 group border-b border-gray-50 last:border-0">
      <div className="flex-1 min-w-0">
        <button
          type="button"
          onClick={onAlterar}
          className="text-sm text-gray-800 hover:text-elos-600 hover:underline text-left"
        >
          {td.nome}
        </button>
        <p className="text-xs text-gray-400 truncate mt-0.5">
          {ativo?.professor ? (
            <>{ativo.professor.nome} <span className="text-gray-300">·</span> desde {formatarData(ativo.inicio)}</>
          ) : (
            <span className="italic">Não atribuído</span>
          )}
        </p>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          title="Marcar como não se aplica"
          onClick={onAlternarAtiva}
          className="p-1.5 text-gray-300 hover:text-amber-500 rounded transition-colors opacity-0 group-hover:opacity-100"
        >
          <i className="ti ti-ban text-sm" aria-hidden="true" />
        </button>
        {temHistorico && (
          <button
            type="button"
            title="Ver histórico"
            onClick={onHistorico}
            className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors"
          >
            <i className="ti ti-history text-sm" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={onAlterar}
          className="flex items-center gap-1 text-xs text-elos-600 hover:text-elos-400 font-medium px-2 py-1 rounded-lg border border-elos-200 hover:border-elos-100 transition-colors whitespace-nowrap"
        >
          <i className="ti ti-user-edit text-xs" aria-hidden="true" />
          Alterar
        </button>
      </div>
    </div>
  )
}

// ── Componente principal ───────────────────────────────────────────────────────

export function DisciplinasTurmaClient({
  turmaId, turno, disciplinas, vinculosPorDisc, professoresPorDisciplina,
}: {
  turmaId: string
  turno: string
  disciplinas: Disciplina[]
  vinculosPorDisc: Record<string, Vinculo[]>
  professoresPorDisciplina: Record<string, ProfessorOpcao[]>
}) {
  const [sheet, setSheet]         = useState<Sheet>(null)
  const [sheetErro, setSheetErro] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const porCategoria = useMemo(() => {
    const acc: Record<string, Disciplina[]> = {}
    for (const td of disciplinas) {
      const cat = td.categoria || 'obrigatoria'
      if (!acc[cat]) acc[cat] = []
      acc[cat].push(td)
    }
    return acc
  }, [disciplinas])

  function fecharSheet() {
    setSheet(null)
    setSheetErro(null)
  }

  function alternarAtiva(td: Disciplina) {
    startTransition(async () => {
      await ativarDesativarDisciplina(td.id, turmaId, !td.ativa)
    })
  }

  function submeterAlteracao(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setSheetErro(null)
    startTransition(async () => {
      const result = await atribuirProfessorForm(fd) as any
      if (result?.error) {
        setSheetErro(result.error)
        return
      }
      setSheet(null)
    })
  }

  function opcoesProfessor(discId: string, ativo?: Vinculo) {
    const base = professoresPorDisciplina[discId] ?? []
    if (ativo?.professor && !base.some(p => p.id === ativo.professor_id)) {
      return [...base, { id: ativo.professor_id, nome: ativo.professor.nome }]
    }
    return base
  }

  return (
    <>
      {ORDEM_CATEGORIA.map(cat => {
        const lista = porCategoria[cat]
        if (!lista?.length) return null

        const ativas   = lista.filter(td => td.ativa)
        const inativas = lista.filter(td => !td.ativa)

        return (
          <div key={cat} className="mb-6">
            <h3 className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2 ml-1">
              {LABEL_CATEGORIA[cat]} ({ativas.length}
              {inativas.length > 0 && ` · ${inativas.length} não se aplica`})
            </h3>

            <div className="card divide-y divide-gray-50">
              {ativas.map(td => {
                const vinculosDisc = vinculosPorDisc[td.disciplinaId] ?? []
                const ativo = vinculosDisc.find(v => !v.fim)
                return (
                  <DisciplinaRow
                    key={td.id}
                    td={td}
                    ativo={ativo}
                    temHistorico={vinculosDisc.length > 0}
                    onAlterar={() => setSheet({ tipo: 'alterar', discId: td.disciplinaId })}
                    onHistorico={() => setSheet({ tipo: 'historico', discId: td.disciplinaId })}
                    onAlternarAtiva={() => alternarAtiva(td)}
                  />
                )
              })}
              {inativas.map(td => (
                <DisciplinaRow
                  key={td.id}
                  td={td}
                  temHistorico={false}
                  onAlterar={() => {}}
                  onHistorico={() => {}}
                  onAlternarAtiva={() => alternarAtiva(td)}
                />
              ))}
            </div>
          </div>
        )
      })}

      {/* ── Sheet: Alterar professor ─────────────────────────────────────── */}
      {sheet?.tipo === 'alterar' && (() => {
        const td = disciplinas.find(d => d.disciplinaId === sheet.discId)
        if (!td) return null
        const vinculosDisc = vinculosPorDisc[td.disciplinaId] ?? []
        const ativo = vinculosDisc.find(v => !v.fim)
        const opcoes = opcoesProfessor(td.disciplinaId, ativo)

        return (
          <Sheet
            title={td.nome}
            subtitle={ativo ? 'Trocar professor' : 'Indicar professor'}
            icone="ti-user-edit"
            erro={sheetErro}
            onClose={fecharSheet}
          >
            <form onSubmit={submeterAlteracao} className="space-y-4">
              <input type="hidden" name="turma_id" value={turmaId} />
              <input type="hidden" name="disciplina_id" value={td.disciplinaId} />
              <div>
                <label className="label">Professor</label>
                <select name="professor_id" className="input" required defaultValue="">
                  <option value="" disabled>Selecionar professor…</option>
                  {opcoes.map(p => (
                    <option key={p.id} value={p.id} disabled={p.id === ativo?.professor_id}>
                      {p.nome}{p.id === ativo?.professor_id ? ' (atual)' : ''}
                    </option>
                  ))}
                </select>
                {opcoes.length === 0 && (
                  <p className="text-xs text-amber-600 mt-1.5">
                    Nenhum professor habilitado para esta disciplina com disponibilidade no turno {turno}.
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={fecharSheet} className="btn-secondary flex-1">
                  Cancelar
                </button>
                <button type="submit" disabled={isPending || opcoes.length === 0} className="btn-primary flex-1">
                  {isPending ? 'Salvando…' : 'Confirmar'}
                </button>
              </div>
            </form>
          </Sheet>
        )
      })()}

      {/* ── Sheet: Ver histórico ─────────────────────────────────────────── */}
      {sheet?.tipo === 'historico' && (() => {
        const td = disciplinas.find(d => d.disciplinaId === sheet.discId)
        if (!td) return null
        const vinculosDisc = vinculosPorDisc[td.disciplinaId] ?? []

        return (
          <Sheet title={td.nome} subtitle="Histórico de professores" icone="ti-history" onClose={fecharSheet}>
            {vinculosDisc.length === 0 ? (
              <p className="text-sm text-gray-400 italic text-center py-6">Nenhum professor atribuído ainda.</p>
            ) : (
              <ul className="space-y-2.5">
                {vinculosDisc.map(v => (
                  <li key={v.id} className="flex items-center gap-3 text-sm">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${!v.fim ? 'bg-elos-400' : 'bg-gray-300'}`} />
                    <span className="flex-1 text-gray-700 truncate">{v.professor?.nome ?? '—'}</span>
                    <span className="text-xs text-gray-400 shrink-0">
                      {formatarData(v.inicio)} → {v.fim ? formatarData(v.fim) : 'atual'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Sheet>
        )
      })()}
    </>
  )
}
