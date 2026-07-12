'use client'

import { useState, useTransition } from 'react'
import {
  criarDisciplina,
  editarDisciplina,
  toggleDisciplina,
  excluirDisciplina,
} from '@/modules/disciplinas/actions'
import { SEGMENTOS_EDUCACIONAIS } from '@/lib/constants'

type PeriodoVigencia = { inicio: string; fim: string | null }

type Disciplina = {
  id: string
  nome: string
  categoria: string
  ativo: boolean
  segmentos: string[]
  periodos_vigencia: PeriodoVigencia[]
  vigencia_automatica: boolean
}

const CAT_LABEL: Record<string, string> = {
  obrigatoria:  'Essencial',
  complementar: 'Complementar',
  extra:        'Extra',
  eletiva:      'Eletiva',
}
const CAT_BADGE: Record<string, string> = {
  obrigatoria:  'badge badge-blue',
  complementar: 'badge badge-purple',
  extra:        'badge badge-amber',
  eletiva:      'badge badge-gray',
}
const CAT_ICON: Record<string, string> = {
  obrigatoria:  'ti-star',
  complementar: 'ti-puzzle',
  extra:        'ti-sparkles',
  eletiva:      'ti-adjustments',
}
const CAT_ORDER = ['obrigatoria', 'complementar', 'extra', 'eletiva']

function formatarData(iso: string) {
  const [ano, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${ano}`
}

function formatarPeriodo(p: PeriodoVigencia) {
  return `${formatarData(p.inicio)} – ${p.fim ? formatarData(p.fim) : 'atual'}`
}

const hoje = () => new Date().toISOString().slice(0, 10)

// ── Sheet deslizante ──────────────────────────────────────────────────────────

function Sheet({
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
                <i className="ti ti-book text-base text-elos-400" />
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

// ── Lista editável de períodos de vigência ────────────────────────────────────

function PeriodosVigenciaEditor({ defaults }: { defaults?: PeriodoVigencia[] }) {
  const [periodos, setPeriodos] = useState<PeriodoVigencia[]>(defaults ?? [])

  function addPeriodo() {
    setPeriodos(p => [...p, { inicio: '', fim: null }])
  }
  function removePeriodo(i: number) {
    setPeriodos(p => p.filter((_, idx) => idx !== i))
  }
  function updatePeriodo(i: number, campo: 'inicio' | 'fim', valor: string) {
    setPeriodos(p => p.map((pd, idx) => idx === i ? { ...pd, [campo]: campo === 'fim' ? (valor || null) : valor } : pd))
  }

  return (
    <div>
      <label className="label">Período de vigência</label>
      <p className="text-xs text-gray-400 mb-2">
        Sem período definido, a disciplina vigora sempre. Deixe o fim em branco se ainda está em vigor.
      </p>
      {periodos.length > 0 && (
        <div className="space-y-2 mb-2">
          {periodos.map((p, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="date"
                name="periodo_inicio"
                value={p.inicio}
                onChange={e => updatePeriodo(i, 'inicio', e.target.value)}
                className="input flex-1"
                required
              />
              <span className="text-xs text-gray-400 shrink-0">até</span>
              <input
                type="date"
                name="periodo_fim"
                value={p.fim ?? ''}
                onChange={e => updatePeriodo(i, 'fim', e.target.value)}
                className="input flex-1"
                placeholder="Em vigor"
              />
              <button
                type="button"
                onClick={() => removePeriodo(i)}
                className="p-1.5 text-gray-400 hover:text-red-500 rounded shrink-0"
              >
                <i className="ti ti-trash text-sm" />
              </button>
            </div>
          ))}
        </div>
      )}
      <button type="button" onClick={addPeriodo} className="btn-secondary btn-sm">
        <i className="ti ti-plus text-sm" />
        Adicionar período
      </button>
    </div>
  )
}

// ── Formulário de disciplina ──────────────────────────────────────────────────

function FormularioDisciplina({
  defaults,
  segmentosEscola,
  isPending,
}: {
  defaults?: { nome?: string; categoria?: string; segmentos?: string[]; periodos_vigencia?: PeriodoVigencia[]; vigencia_automatica?: boolean }
  segmentosEscola: string[]
  isPending: boolean
}) {
  const segmentosPadrao = SEGMENTOS_EDUCACIONAIS.filter(s =>
    segmentosEscola.length === 0 || segmentosEscola.includes(s)
  )

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="disciplina-nome" className="label">Nome *</label>
        <input
          id="disciplina-nome"
          name="nome"
          type="text"
          className="input"
          placeholder="Ex: Matemática"
          defaultValue={defaults?.nome ?? ''}
          required
        />
      </div>

      <div>
        <label htmlFor="disciplina-categoria" className="label">Tipo</label>
        <select id="disciplina-categoria" name="categoria" className="input" defaultValue={defaults?.categoria ?? 'complementar'}>
          {CAT_ORDER.map(c => (
            <option key={c} value={c}>{CAT_LABEL[c]}</option>
          ))}
        </select>
      </div>

      {segmentosPadrao.length > 0 && (
        <div>
          <label className="label">Segmentos</label>
          <p className="text-xs text-gray-400 mb-2">Deixe todos desmarcados para aplicar a todos os segmentos.</p>
          <div className="grid grid-cols-2 gap-2">
            {segmentosPadrao.map(seg => (
              <label
                key={seg}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-gray-200 hover:border-elos-200 hover:bg-elos-50 cursor-pointer transition-colors has-[:checked]:border-elos-400 has-[:checked]:bg-elos-50"
              >
                <input
                  type="checkbox"
                  name="segmentos"
                  value={seg}
                  defaultChecked={defaults?.segmentos?.includes(seg) ?? false}
                  className="accent-elos-400"
                />
                <span className="text-sm text-gray-700">{seg}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-gray-200 hover:border-elos-200 hover:bg-elos-50 cursor-pointer transition-colors has-[:checked]:border-elos-400 has-[:checked]:bg-elos-50">
        <input
          type="checkbox"
          name="vigencia_automatica"
          defaultChecked={defaults?.vigencia_automatica ?? false}
          className="accent-elos-400"
        />
        <span className="text-sm text-gray-700">Registrar vigência automaticamente ao iniciar novo ano letivo</span>
      </label>

      <PeriodosVigenciaEditor defaults={defaults?.periodos_vigencia} />

      <button type="submit" disabled={isPending} className="btn-primary w-full">
        {isPending ? 'Salvando…' : 'Salvar'}
      </button>
    </div>
  )
}

// ── Linha de disciplina ───────────────────────────────────────────────────────
// Os segmentos ficam ocultos: aparecem ao passar o mouse na linha ou ao clicar
// no botão de segmentos.

function DisciplinaRow({
  d,
  onEditar,
  onToggle,
  onExcluir,
}: {
  d: Disciplina
  onEditar: () => void
  onToggle: () => void
  onExcluir: () => void
}) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [segmentosFixos, setSegmentosFixos] = useState(false)

  const dataAtual = hoje()
  const foraDeVigencia = d.periodos_vigencia.length > 0 &&
    !d.periodos_vigencia.some(p => p.inicio <= dataAtual && (!p.fim || p.fim >= dataAtual))

  return (
    <div
      className={`px-4 py-3 hover:bg-gray-50 group border-b border-gray-50 last:border-0 cursor-pointer ${!d.ativo ? 'opacity-60' : ''}`}
      onClick={onEditar}
    >
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm text-gray-800">{d.nome}</p>
            <span className={CAT_BADGE[d.categoria] ?? 'badge badge-gray'}>
              {CAT_LABEL[d.categoria] ?? d.categoria}
            </span>
            <span className={d.ativo ? 'badge badge-green' : 'badge badge-gray'}>
              {d.ativo ? 'Ativa' : 'Inativa'}
            </span>
            {d.periodos_vigencia.length > 0 && (
              <span
                className="badge badge-gray text-xs"
                style={foraDeVigencia ? { backgroundColor: '#FDEBE3', color: '#C05621' } : undefined}
                title={foraDeVigencia ? 'Fora do período de vigência' : undefined}
              >
                <i className="ti ti-calendar text-xs" />
                {d.periodos_vigencia.map(formatarPeriodo).join(' · ')}
              </span>
            )}
            {d.vigencia_automatica && (
              <span className="badge badge-gray text-xs" title="Uma nova vigência é registrada automaticamente ao iniciar um novo ano letivo">
                <i className="ti ti-refresh text-xs" />
                Auto
              </span>
            )}
          </div>

          {/* Segmentos: visíveis no hover da linha ou com o botão fixado */}
          <div className={`flex-wrap gap-1 mt-1.5 ${segmentosFixos ? 'flex' : 'hidden group-hover:flex'}`}>
            {d.segmentos.length > 0 ? (
              d.segmentos.map(s => (
                <span key={s} className="badge badge-gray text-xs">{s}</span>
              ))
            ) : (
              <span className="text-xs text-gray-400 italic">Todos os segmentos</span>
            )}
          </div>
        </div>

        <div onClick={e => e.stopPropagation()} className="shrink-0 pt-0.5">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">Excluir?</span>
              <button
                type="button"
                onClick={() => { setConfirmDelete(false); onExcluir() }}
                className="text-xs text-red-500 hover:text-red-700 font-medium"
              >
                Sim
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="text-xs text-gray-400 hover:text-gray-600"
              >
                Não
              </button>
            </div>
          ) : (
            <div className="flex gap-0.5">
              <button
                type="button"
                title={segmentosFixos ? 'Ocultar segmentos' : 'Ver segmentos'}
                onClick={() => setSegmentosFixos(v => !v)}
                className={`p-1.5 rounded transition-colors ${segmentosFixos ? 'text-elos-400' : 'text-gray-400 hover:text-elos-600 opacity-0 group-hover:opacity-100'}`}
              >
                <i className="ti ti-category text-sm" />
              </button>
              <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  type="button" title="Editar" onClick={onEditar}
                  className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors"
                >
                  <i className="ti ti-pencil text-sm" />
                </button>
                <button
                  type="button"
                  title={d.ativo ? 'Desativar' : 'Reativar'}
                  onClick={onToggle}
                  className="p-1.5 text-gray-400 hover:text-amber-500 rounded transition-colors"
                >
                  <i className={`ti ${d.ativo ? 'ti-circle-off' : 'ti-circle-check'} text-sm`} />
                </button>
                <button
                  type="button" title="Excluir" onClick={() => setConfirmDelete(true)}
                  className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors"
                >
                  <i className="ti ti-trash text-sm" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────

type SheetState =
  | null
  | { tipo: 'nova' }
  | { tipo: 'editar'; disciplina: Disciplina }

export function DisciplinasClient({
  disciplinas,
  segmentosEscola,
  subtitle,
}: {
  disciplinas: Disciplina[]
  segmentosEscola: string[]
  subtitle: string
}) {
  const [busca, setBusca]              = useState('')
  const [filtroStatus, setFiltroStatus] = useState('todos')
  const [sheet, setSheet]              = useState<SheetState>(null)
  const [erro, setErro]                = useState<string | null>(null)
  const [isPending, startTransition]   = useTransition()
  const [gruposFechados, setGruposFechados] = useState<Record<string, boolean>>({})

  function submitSheet(action: (fd: FormData) => Promise<{ error?: string } | { success: boolean }>, e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErro(null)
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      const r = await action(fd)
      if (r && 'error' in r && r.error) { setErro(r.error); return }
      setSheet(null)
    })
  }

  function handleToggle(d: Disciplina) {
    startTransition(async () => {
      const r = await toggleDisciplina(d.id, !d.ativo)
      if (r && 'error' in r && r.error) setErro(r.error)
    })
  }

  function handleExcluir(id: string) {
    startTransition(async () => {
      const r = await excluirDisciplina(id)
      if (r && 'error' in r && r.error) setErro(r.error)
    })
  }

  function toggleGrupo(cat: string) {
    setGruposFechados(g => ({ ...g, [cat]: !g[cat] }))
  }

  const grupos: Record<string, Disciplina[]> = {}
  const filtradas = disciplinas.filter(d => {
    const textMatch = !busca || d.nome.toLowerCase().includes(busca.toLowerCase())
    const statusMatch = filtroStatus === 'todos' || (filtroStatus === 'ativa' ? d.ativo : !d.ativo)
    return textMatch && statusMatch
  })
  for (const d of filtradas) {
    const cat = d.categoria || 'obrigatoria'
    if (!grupos[cat]) grupos[cat] = []
    grupos[cat].push(d)
  }

  const totalAtivas  = disciplinas.filter(d => d.ativo).length
  const totalInativas = disciplinas.filter(d => !d.ativo).length
  const resumo = [
    totalAtivas   > 0 ? `${totalAtivas} ativa${totalAtivas !== 1 ? 's' : ''}`     : null,
    totalInativas > 0 ? `${totalInativas} inativa${totalInativas !== 1 ? 's' : ''}` : null,
  ].filter(Boolean).join(' · ')

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Disciplinas</h1>
          <p className="text-sm text-gray-400 mt-0.5">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => { setErro(null); setSheet({ tipo: 'nova' }) }}
          className="btn-primary"
        >
          <i className="ti ti-plus text-sm" />
          Nova disciplina
        </button>
      </div>

      <div className="page-body space-y-4">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <i className="ti ti-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none text-sm" />
            <input
              type="text"
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder="Buscar por nome…"
              className="input pl-9"
            />
            {busca && (
              <button type="button" onClick={() => setBusca('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                <i className="ti ti-x text-sm" />
              </button>
            )}
          </div>

          <select value={filtroStatus} onChange={e => setFiltroStatus(e.target.value)} className="input w-44 shrink-0">
            <option value="todos">Todos os status</option>
            <option value="ativa">Ativas</option>
            <option value="inativa">Inativas</option>
          </select>
        </div>

        {resumo && <p className="text-xs text-gray-400">{resumo}</p>}

        {erro && (
          <p className="text-sm text-red-500 bg-red-50 rounded-lg px-4 py-2">{erro}</p>
        )}

        {/* Lista agrupada por categoria — um card em acordeão por categoria */}
        {filtradas.length === 0 ? (
          <div className="card py-12 text-center">
            <i className="ti ti-book text-3xl text-gray-200 block mb-2" />
            <p className="text-sm text-gray-500 font-medium">
              {busca || filtroStatus !== 'todos' ? 'Nenhum resultado para este filtro.' : 'Nenhuma disciplina cadastrada ainda.'}
            </p>
            {!busca && filtroStatus === 'todos' && (
              <p className="text-xs text-gray-400 mt-1">Use o botão &ldquo;Nova disciplina&rdquo; para adicionar a primeira.</p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {CAT_ORDER.filter(cat => grupos[cat]?.length).map(cat => {
              const isOpen = !gruposFechados[cat]
              const itens = grupos[cat]
              const nAtivas   = itens.filter(d => d.ativo).length
              const nInativas = itens.filter(d => !d.ativo).length
              const resumoCategoria = [
                nAtivas   > 0 ? `${nAtivas} ativa${nAtivas !== 1 ? 's' : ''}`     : null,
                nInativas > 0 ? `${nInativas} inativa${nInativas !== 1 ? 's' : ''}` : null,
              ].filter(Boolean).join(' · ')

              return (
                <div key={cat} className="card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleGrupo(cat)}
                    className={`w-full flex items-center gap-3 px-4 py-3.5 transition-colors text-left ${isOpen ? 'bg-elos-50' : 'hover:bg-gray-50'}`}
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isOpen ? 'bg-white' : 'bg-elos-50'}`}>
                      <i className={`ti ${CAT_ICON[cat] ?? 'ti-book'} text-lg text-elos-400`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium ${isOpen ? 'text-elos-600' : 'text-gray-800'}`}>{CAT_LABEL[cat]}s</p>
                      <p className="text-xs text-elos-400">{resumoCategoria}</p>
                    </div>
                    <i className={`ti ti-chevron-down text-sm text-gray-300 transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && (
                    <div className="border-t border-gray-100">
                      {itens.map(d => (
                        <DisciplinaRow
                          key={d.id}
                          d={d}
                          onEditar={() => { setErro(null); setSheet({ tipo: 'editar', disciplina: d }) }}
                          onToggle={() => handleToggle(d)}
                          onExcluir={() => handleExcluir(d.id)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Sheet: Nova disciplina */}
      {sheet?.tipo === 'nova' && (
        <Sheet
          title="Nova disciplina"
          subtitle="Preencha os dados da disciplina"
          onClose={() => setSheet(null)}
        >
          <form onSubmit={e => submitSheet(criarDisciplina, e)}>
            {erro && <p className="text-sm text-red-500 mb-4">{erro}</p>}
            <FormularioDisciplina segmentosEscola={segmentosEscola} isPending={isPending} />
          </form>
        </Sheet>
      )}

      {/* Sheet: Editar disciplina */}
      {sheet?.tipo === 'editar' && (
        <Sheet
          title={sheet.disciplina.nome}
          subtitle="Editar disciplina"
          onClose={() => setSheet(null)}
        >
          <form key={sheet.disciplina.id} onSubmit={e => submitSheet(editarDisciplina, e)}>
            <input type="hidden" name="id" value={sheet.disciplina.id} />
            {erro && <p className="text-sm text-red-500 mb-4">{erro}</p>}
            <FormularioDisciplina
              defaults={{
                nome:                sheet.disciplina.nome,
                categoria:           sheet.disciplina.categoria,
                segmentos:           sheet.disciplina.segmentos,
                periodos_vigencia:   sheet.disciplina.periodos_vigencia,
                vigencia_automatica: sheet.disciplina.vigencia_automatica,
              }}
              segmentosEscola={segmentosEscola}
              isPending={isPending}
            />
          </form>
        </Sheet>
      )}
    </>
  )
}
