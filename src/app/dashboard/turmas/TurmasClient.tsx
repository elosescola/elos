'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  criarTurma,
  editarTurma,
  excluirTurmaForm,
  ativarDesativarTurmaForm,
} from '@/modules/turmas/actions'
import { TURNOS_TURMA } from '@/lib/constants'

export type TurmaItem = {
  id: string
  nome: string
  serie: string
  segmento: string
  turno: string
  ativo: boolean
  ano: number | null
  nAlunos: number
}

export type SerieSegmento = { segmento: string; serie: string; ordem: number }

type Sheet = null | { tipo: 'nova' } | { tipo: 'editar'; turma: TurmaItem }

// ── Sheet deslizante ──────────────────────────────────────────────────────────

function SheetShell({
  title, subtitle, onClose, children,
}: {
  title: string; subtitle: string; onClose: () => void; children: React.ReactNode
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
                <i className="ti ti-school text-base text-elos-400" />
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
          {children}
        </div>
      </div>
    </>
  )
}

// ── Formulário de turma ───────────────────────────────────────────────────────
// A Série é uma lista fixa por segmento (segmentos_series): selecione o
// segmento antes.

function FormularioTurma({
  defaults,
  anoDefault,
  series,
  segmentos,
  isPending,
}: {
  defaults?: TurmaItem
  anoDefault: number
  series: SerieSegmento[]
  segmentos: string[]
  isPending: boolean
}) {
  const [segmento, setSegmento] = useState(defaults?.segmento ?? '')

  const seriesDoSegmento = useMemo(
    () => series.filter(s => s.segmento === segmento).sort((a, b) => a.ordem - b.ordem),
    [series, segmento]
  )

  return (
    <div className="grid grid-cols-2 gap-4">
      <div>
        <label className="label">Ano letivo *</label>
        <input
          name="ano" type="number" className="input"
          defaultValue={defaults?.ano ?? anoDefault}
          min={2020} max={2040} required
        />
      </div>
      <div>
        <label className="label">Segmento *</label>
        <select
          name="segmento" className="input" required
          value={segmento}
          onChange={e => setSegmento(e.target.value)}
        >
          <option value="">Selecione…</option>
          {segmentos.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Série *</label>
        <select name="serie" className="input" required defaultValue={defaults?.serie ?? ''} disabled={!segmento}>
          <option value="">{segmento ? 'Selecione…' : 'Selecione o segmento antes'}</option>
          {seriesDoSegmento.map(s => <option key={s.serie} value={s.serie}>{s.serie}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Identificação *</label>
        <input name="nome" type="text" className="input" placeholder="Ex: A, B, Turma 1" defaultValue={defaults?.nome ?? ''} required />
      </div>
      <div className="col-span-2">
        <label className="label">Turno *</label>
        <select name="turno" className="input" required defaultValue={defaults?.turno ?? ''}>
          <option value="">Selecione…</option>
          {TURNOS_TURMA.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <div className="col-span-2">
        <button type="submit" disabled={isPending} className="btn-primary w-full">
          {isPending ? 'Salvando…' : 'Salvar'}
        </button>
      </div>
    </div>
  )
}

// ── Linha de turma ────────────────────────────────────────────────────────────

function TurmaRow({
  t, onAbrir, onEditar, isPending, onErro,
}: {
  t: TurmaItem
  onAbrir: () => void
  onEditar: () => void
  isPending: boolean
  onErro: (msg: string) => void
}) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [, startTransition] = useTransition()

  function handleExcluir() {
    setConfirmDelete(false)
    const fd = new FormData()
    fd.set('turma_id', t.id)
    startTransition(async () => {
      const r = await excluirTurmaForm(fd) as any
      if (r?.error) onErro(r.error)
    })
  }

  return (
    <div
      className={`flex items-center gap-3 px-4 py-3 hover:bg-gray-50 group border-b border-gray-50 last:border-0 cursor-pointer ${!t.ativo ? 'opacity-60' : ''}`}
      onClick={onAbrir}
    >
      <div className="w-9 h-9 rounded-xl bg-elos-50 flex items-center justify-center shrink-0">
        <i className="ti ti-school text-base text-elos-400" />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm text-gray-800">
            {t.serie}
            <span className="text-gray-300 mx-1.5">·</span>
            {t.nome}
          </p>
          <span className="badge badge-gray">{t.turno}</span>
          {!t.ativo && <span className="badge badge-gray">Inativa</span>}
        </div>
        <p className="text-xs text-gray-400 mt-0.5">
          <i className="ti ti-users mr-1" aria-hidden="true" />
          {t.nAlunos} aluno{t.nAlunos !== 1 ? 's' : ''}
        </p>
      </div>

      <div className="flex items-center gap-0.5 shrink-0" onClick={e => e.stopPropagation()}>
        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500">Excluir?</span>
            <button type="button" onClick={handleExcluir} className="text-xs text-red-500 hover:text-red-700 font-medium">Sim</button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="text-xs text-gray-400 hover:text-gray-600">Não</button>
          </div>
        ) : (
          <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              type="button" title="Editar" onClick={onEditar}
              className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors"
            >
              <i className="ti ti-pencil text-sm" />
            </button>
            <form action={ativarDesativarTurmaForm}>
              <input type="hidden" name="turma_id" value={t.id} />
              <input type="hidden" name="ativo" value={t.ativo ? 'false' : 'true'} />
              <button
                type="submit"
                title={t.ativo ? 'Desativar' : 'Reativar'}
                disabled={isPending}
                className={`p-1.5 rounded transition-colors ${t.ativo ? 'text-gray-400 hover:text-amber-500' : 'text-elos-400 hover:text-elos-600'}`}
              >
                <i className={`ti ${t.ativo ? 'ti-circle-off' : 'ti-circle-check'} text-sm`} />
              </button>
            </form>
            <button
              type="button" title="Excluir" onClick={() => setConfirmDelete(true)}
              className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors"
            >
              <i className="ti ti-trash text-sm" />
            </button>
          </div>
        )}
        <i className="ti ti-chevron-right text-gray-300 ml-1" aria-hidden="true" />
      </div>
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────

export function TurmasClient({
  turmas,
  series,
  segmentos,
  anoAtual,
  subtitle,
}: {
  turmas: TurmaItem[]
  series: SerieSegmento[]
  segmentos: string[]
  anoAtual: number
  subtitle: string
}) {
  const router = useRouter()
  const [ano, setAno]               = useState(anoAtual)
  const [busca, setBusca]           = useState('')
  const [sheet, setSheet]           = useState<Sheet>(null)
  const [erro, setErro]             = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  // Filtro de ano é obrigatório: opções = anos existentes + atual e próximo
  const anosDisponiveis = useMemo(() => {
    const anos = new Set<number>([anoAtual, anoAtual + 1])
    for (const t of turmas) if (t.ano) anos.add(t.ano)
    return Array.from(anos).sort((a, b) => b - a)
  }, [turmas, anoAtual])

  const filtradas = useMemo(() =>
    turmas.filter(t => {
      if (t.ano !== ano) return false
      const texto = busca.toLowerCase()
      return !busca ||
        t.nome.toLowerCase().includes(texto) ||
        t.serie.toLowerCase().includes(texto) ||
        t.segmento.toLowerCase().includes(texto)
    }),
  [turmas, ano, busca])

  // Agrupa por segmento (ordem pedagógica das séries do sistema)
  const ordemSegmentos = useMemo(() => {
    const ordem = Array.from(new Set(series.map(s => s.segmento)))
    return (a: string, b: string) => {
      const ia = ordem.indexOf(a); const ib = ordem.indexOf(b)
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
    }
  }, [series])

  const grupos = useMemo(() => {
    const g: Record<string, TurmaItem[]> = {}
    for (const t of filtradas) {
      const seg = t.segmento || 'Outros'
      if (!g[seg]) g[seg] = []
      g[seg].push(t)
    }
    for (const seg of Object.keys(g)) {
      const ordemSerie = new Map(series.filter(s => s.segmento === seg).map(s => [s.serie, s.ordem]))
      g[seg].sort((a, b) =>
        (ordemSerie.get(a.serie) ?? 99) - (ordemSerie.get(b.serie) ?? 99) ||
        a.nome.localeCompare(b.nome)
      )
    }
    return g
  }, [filtradas, series])

  function submitSheet(action: (fd: FormData) => Promise<unknown>, e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setErro(null)
    startTransition(async () => {
      const result = await action(fd) as any
      if (result?.error) {
        setErro(result.error)
        return
      }
      setSheet(null)
      // Nova turma: abre direto a tela de edição (disciplinas + alunos)
      if (result?.turma_id) router.push(`/dashboard/turmas/${result.turma_id}`)
    })
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Turmas</h1>
          <p className="text-sm text-gray-400 mt-0.5">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => { setErro(null); setSheet({ tipo: 'nova' }) }}
          className="btn-primary"
        >
          <i className="ti ti-plus text-sm" />
          Nova turma
        </button>
      </div>

      <div className="page-body space-y-4">
        {/* Barra de ferramentas */}
        <div className="flex gap-3">
          <div className="relative flex-1">
            <i className="ti ti-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none text-sm" />
            <input
              type="text"
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder="Buscar por série, identificação ou segmento…"
              className="input pl-9"
            />
            {busca && (
              <button type="button" onClick={() => setBusca('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                <i className="ti ti-x text-sm" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label className="label mb-0">Ano *</label>
            <select value={ano} onChange={e => setAno(parseInt(e.target.value))} className="input w-28">
              {anosDisponiveis.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
        </div>

        {erro && (
          <p className="text-sm text-red-500 bg-red-50 rounded-lg px-4 py-2">{erro}</p>
        )}

        {/* Lista agrupada por segmento */}
        {filtradas.length === 0 ? (
          <div className="card p-12 text-center">
            <i className="ti ti-school text-4xl text-gray-200 block mb-3" aria-hidden="true" />
            <p className="text-sm text-gray-500 font-medium">
              {busca ? 'Nenhum resultado para este filtro.' : `Nenhuma turma em ${ano}`}
            </p>
            {!busca && (
              <p className="text-xs text-gray-400 mt-1">Use o botão &ldquo;Nova turma&rdquo; para criar a primeira turma de {ano}.</p>
            )}
          </div>
        ) : (
          Object.keys(grupos).sort(ordemSegmentos).map(seg => (
            <section key={seg}>
              <h3 className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2 pl-0.5">
                {seg}
              </h3>
              <div className="card overflow-hidden">
                {grupos[seg].map(t => (
                  <TurmaRow
                    key={t.id}
                    t={t}
                    isPending={isPending}
                    onAbrir={() => router.push(`/dashboard/turmas/${t.id}`)}
                    onEditar={() => { setErro(null); setSheet({ tipo: 'editar', turma: t }) }}
                    onErro={setErro}
                  />
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      {/* Sheet: Nova turma */}
      {sheet?.tipo === 'nova' && (
        <SheetShell
          title="Nova turma"
          subtitle="As disciplinas do segmento vigentes no ano serão configuradas automaticamente"
          onClose={() => setSheet(null)}
        >
          <form onSubmit={e => submitSheet(criarTurma, e)}>
            {erro && <p className="text-sm text-red-500 mb-4">{erro}</p>}
            <FormularioTurma anoDefault={ano} series={series} segmentos={segmentos} isPending={isPending} />
          </form>
        </SheetShell>
      )}

      {/* Sheet: Editar turma */}
      {sheet?.tipo === 'editar' && (
        <SheetShell
          title={`${sheet.turma.serie} · ${sheet.turma.nome}`}
          subtitle="Editar dados da turma"
          onClose={() => setSheet(null)}
        >
          <form onSubmit={e => submitSheet(editarTurma, e)}>
            <input type="hidden" name="turma_id" value={sheet.turma.id} />
            {erro && <p className="text-sm text-red-500 mb-4">{erro}</p>}
            <FormularioTurma
              defaults={sheet.turma}
              anoDefault={ano}
              series={series}
              segmentos={segmentos}
              isPending={isPending}
            />
          </form>
        </SheetShell>
      )}
    </>
  )
}
