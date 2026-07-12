'use client'

import { useMemo, useState, useTransition } from 'react'
import { editarTurma } from '@/modules/turmas/actions'
import { TURNOS_TURMA } from '@/lib/constants'
import type { SerieSegmento } from '../TurmasClient'

// Card recolhível com os dados da turma (a Série é lista fixa por segmento)
export function TurmaDadosCard({
  turma,
  series,
  segmentos,
}: {
  turma: { id: string; nome: string; serie: string; segmento: string; turno: string; ano: number | null }
  series: SerieSegmento[]
  segmentos: string[]
}) {
  const [aberto, setAberto]   = useState(false)
  const [segmento, setSegmento] = useState(turma.segmento)
  const [erro, setErro]       = useState<string | null>(null)
  const [ok, setOk]           = useState(false)
  const [isPending, startTransition] = useTransition()

  const seriesDoSegmento = useMemo(
    () => series.filter(s => s.segmento === segmento).sort((a, b) => a.ordem - b.ordem),
    [series, segmento]
  )

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setErro(null)
    setOk(false)
    startTransition(async () => {
      const r = await editarTurma(fd) as any
      if (r?.error) { setErro(r.error); return }
      setOk(true)
    })
  }

  return (
    <div className="card overflow-hidden">
      <button
        type="button"
        onClick={() => setAberto(v => !v)}
        className="w-full flex items-center gap-3 px-5 py-4 hover:bg-gray-50 transition-colors text-left"
      >
        <div className="w-8 h-8 rounded-xl bg-elos-50 flex items-center justify-center shrink-0">
          <i className="ti ti-adjustments text-sm text-elos-400" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-800">Dados da turma</p>
          <p className="text-xs text-gray-400 truncate mt-0.5">
            {turma.segmento} · {turma.serie} {turma.nome} · {turma.turno}{turma.ano ? ` · ${turma.ano}` : ''}
          </p>
        </div>
        <i className={`ti ${aberto ? 'ti-chevron-up' : 'ti-chevron-down'} text-gray-400 shrink-0`} aria-hidden="true" />
      </button>

      {aberto && (
        <form onSubmit={handleSubmit} className="border-t border-gray-50 p-5 space-y-4">
          <input type="hidden" name="turma_id" value={turma.id} />

          {erro && <p className="text-sm text-red-500 bg-red-50 rounded-lg px-3 py-2">{erro}</p>}
          {ok && !erro && <p className="text-sm text-elos-600 bg-elos-50 rounded-lg px-3 py-2">Dados salvos.</p>}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Ano letivo *</label>
              <input name="ano" type="number" className="input" defaultValue={turma.ano ?? new Date().getFullYear()} min={2020} max={2040} required />
            </div>
            <div>
              <label className="label">Segmento *</label>
              <select name="segmento" className="input" required value={segmento} onChange={e => setSegmento(e.target.value)}>
                <option value="">Selecione…</option>
                {segmentos.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Série *</label>
              <select name="serie" className="input" required defaultValue={turma.serie} disabled={!segmento}>
                <option value="">{segmento ? 'Selecione…' : 'Selecione o segmento antes'}</option>
                {seriesDoSegmento.map(s => <option key={s.serie} value={s.serie}>{s.serie}</option>)}
                {/* Mantém a série atual selecionável mesmo fora da lista vigente */}
                {turma.serie && !seriesDoSegmento.some(s => s.serie === turma.serie) && (
                  <option value={turma.serie}>{turma.serie}</option>
                )}
              </select>
            </div>
            <div>
              <label className="label">Identificação *</label>
              <input name="nome" type="text" className="input" defaultValue={turma.nome} required />
            </div>
            <div className="col-span-2">
              <label className="label">Turno *</label>
              <select name="turno" className="input" required defaultValue={turma.turno}>
                <option value="">Selecione…</option>
                {TURNOS_TURMA.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>

          <button type="submit" disabled={isPending} className="btn-primary">
            {isPending ? 'Salvando…' : 'Salvar dados'}
          </button>
        </form>
      )}
    </div>
  )
}
