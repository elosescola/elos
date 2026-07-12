'use client'

import { useState, useMemo, useTransition, useEffect } from 'react'
import { iniciaisNome } from '@/lib/utils'
import { maskCpf, maskTelefone } from '@/lib/masks'
import { STATUS_REGISTRO_MAP, SITUACAO_MAP } from '@/lib/constants'
import { reenviarConvite, excluirConvitePermanente } from '@/modules/convites/actions'
import {
  cadastrarProfessorForm,
  editarProfessorForm,
  editarConviteProfessorForm,
  desativarProfessorForm,
  ativarProfessorForm,
  convidarProfessorForm,
  excluirProfessorForm,
} from '@/modules/professores/actions'
import { normalizarTurnosDisponibilidade, normalizarSegmentosAtuacao } from '@/modules/professores/utils'

// ── Types ─────────────────────────────────────────────────────────────────────

type DisciplinaDisp = { id: string; nome: string; categoria: string; segmentos: string[] }

// Vínculo efetivo: disciplina + segmento em que o professor leciona
type DisciplinaVinculo = { id: string; nome: string; categoria: string; segmento: string }

type Professor = {
  id: string
  nome: string
  email: string
  telefone: string | null
  cpf: string | null
  data_nascimento: string | null
  turnos_disponibilidade?: string[] | null
  segmentos_atuacao?: string[] | null
  observacoes?: string | null
  avatar_url: string | null
  ativo: boolean
  status_registro: string
  data_admissao: string | null
  data_desligamento: string | null
  convite_id: string | null
  disciplinas: DisciplinaVinculo[]
}

type Convite = {
  id: string
  email: string
  nome: string | null
  status: string
  expira_em: string
  enviado: boolean
  disciplinas_ids: string[]
}

type Sheet =
  | null
  | { tipo: 'novo' }
  | { tipo: 'editar-professor'; professor: Professor }
  | { tipo: 'editar-convite';  convite: Convite }

// ── Badges ────────────────────────────────────────────────────────────────────

function RegistroBadge({ status }: { status: string }) {
  const s = STATUS_REGISTRO_MAP[status] ?? { label: status, cls: 'badge badge-gray' }
  return <span className={s.cls}>{s.label}</span>
}

function SituacaoBadge({ ativo }: { ativo: boolean }) {
  const s = SITUACAO_MAP[ativo ? 'ativo' : 'inativo']
  return <span className={s.cls}>{s.label}</span>
}

function AvatarCircle({ nome, url }: { nome: string; url: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (url) return <img src={url} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
  return (
    <div className="w-9 h-9 rounded-full bg-elos-100 flex items-center justify-center text-xs text-elos-600 shrink-0">
      {iniciaisNome(nome || '?')}
    </div>
  )
}

// ── Linha unificada (professor com perfil) ────────────────────────────────────

function ProfessorRow({ p, onEditar, isPending }: { p: Professor; onEditar: () => void; isPending: boolean }) {
  const [confirmDelete, setConfirmDelete] = useState(false)

  const podeConvidar = p.status_registro === 'registrado' || p.status_registro === 'convidado'
  const labelConvite = p.status_registro === 'registrado' ? 'Convidar' : 'Reenviar'

  return (
    <div
      className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 group border-b border-gray-50 last:border-0 cursor-pointer"
      onClick={onEditar}
    >
      <AvatarCircle nome={p.nome} url={p.avatar_url} />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm text-gray-800">{p.nome || p.email}</p>
          <RegistroBadge status={p.status_registro} />
          <SituacaoBadge ativo={p.ativo} />
        </div>
        <p className="text-xs text-gray-400 truncate mt-0.5">{p.email}</p>
      </div>

      {/* Ações — não propagam o clique da linha */}
      <div
        className="flex items-center gap-2 shrink-0"
        onClick={e => e.stopPropagation()}
      >
        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500">Excluir?</span>
            <form action={excluirProfessorForm as any}>
              <input type="hidden" name="professor_id" value={p.id} />
              <button type="submit" className="text-xs text-red-500 hover:text-red-700 font-medium">Sim</button>
            </form>
            <button type="button" onClick={() => setConfirmDelete(false)} className="text-xs text-gray-400 hover:text-gray-600">
              Não
            </button>
          </div>
        ) : (
          <>
            <div className={`flex gap-0.5 ${p.ativo ? 'opacity-0 group-hover:opacity-100 transition-opacity' : ''}`}>
              <button
                type="button" title="Editar" onClick={onEditar}
                className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors"
              >
                <i className="ti ti-pencil text-sm" />
              </button>

              {p.ativo ? (
                <form action={desativarProfessorForm}>
                  <input type="hidden" name="professor_id" value={p.id} />
                  <button type="submit" title="Desativar" className="p-1.5 text-gray-400 hover:text-amber-500 rounded transition-colors">
                    <i className="ti ti-circle-off text-sm" />
                  </button>
                </form>
              ) : (
                <form action={ativarProfessorForm}>
                  <input type="hidden" name="professor_id" value={p.id} />
                  <button type="submit" title="Reativar" className="p-1.5 text-elos-400 hover:text-elos-600 rounded transition-colors">
                    <i className="ti ti-circle-check text-sm" />
                  </button>
                </form>
              )}

              <button
                type="button" title="Excluir" onClick={() => setConfirmDelete(true)}
                className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors"
              >
                <i className="ti ti-trash text-sm" />
              </button>
            </div>

            {podeConvidar && (
              <form action={convidarProfessorForm as any}>
                <input type="hidden" name="professor_id" value={p.id} />
                <button
                  type="submit"
                  disabled={isPending}
                  className="flex items-center gap-1 text-xs text-elos-600 hover:text-elos-400 font-medium px-2 py-1 rounded-lg border border-elos-200 hover:border-elos-100 transition-colors"
                >
                  <i className="ti ti-send text-xs" />
                  {labelConvite}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// ── Linha de convite sem perfil ───────────────────────────────────────────────

function ConviteRow({ c, onEditar }: { c: Convite; onEditar: () => void }) {
  const nome  = c.nome ?? c.email
  const email = c.nome ? c.email : ''
  const statusRegistro = !c.enviado ? 'registrado' : 'convidado'

  return (
    <div
      className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 group border-b border-gray-50 last:border-0 cursor-pointer"
      onClick={onEditar}
    >
      <AvatarCircle nome={nome} url={null} />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm text-gray-700">{nome}</p>
          <RegistroBadge status={statusRegistro} />
        </div>
        {email && <p className="text-xs text-gray-400 truncate mt-0.5">{email}</p>}
      </div>

      <div className="flex items-center gap-2 shrink-0" onClick={e => e.stopPropagation()}>
        <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <button type="button" title="Editar" onClick={onEditar} className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors">
            <i className="ti ti-pencil text-sm" />
          </button>
          <form action={excluirConvitePermanente.bind(null, c.id) as any}>
            <button type="submit" title="Excluir" className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors">
              <i className="ti ti-trash text-sm" />
            </button>
          </form>
        </div>

        <form action={reenviarConvite.bind(null, c.id) as any}>
          <button
            type="submit"
            className="flex items-center gap-1 text-xs text-elos-600 hover:text-elos-400 font-medium px-2 py-1 rounded-lg border border-elos-200 hover:border-elos-100 transition-colors"
          >
            <i className="ti ti-send text-xs" />
            {c.enviado ? 'Reenviar' : 'Convidar'}
          </button>
        </form>
      </div>
    </div>
  )
}

// ── Painel deslizante ─────────────────────────────────────────────────────────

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
                <i className="ti ti-chalkboard text-base text-elos-400" />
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

// ── Campos de pessoa ──────────────────────────────────────────────────────────

const TURNOS_DISPONIBILIDADE = [
  { value: 'matutino', label: 'Matutino' },
  { value: 'vespertino', label: 'Vespertino' },
  { value: 'noturno', label: 'Noturno' },
  { value: 'integral_manha', label: 'Integral Manhã' },
  { value: 'integral_tarde', label: 'Integral Tarde' },
]

function CamposPessoa({
  defaults, emailHint, showDatas = false, showFoto = true,
  segmentosEscola, segmentosAtuacao, onSegmentosAtuacaoChange,
}: {
  defaults?: {
    nome?: string; email?: string; telefone?: string; cpf?: string
    data_nascimento?: string; data_admissao?: string; data_desligamento?: string
    turnos_disponibilidade?: string[]; avatar_url?: string | null; observacoes?: string
  }
  emailHint?: string
  showDatas?: boolean
  showFoto?: boolean
  segmentosEscola: string[]
  segmentosAtuacao: string[]
  onSegmentosAtuacaoChange: (segmentos: string[]) => void
}) {
  const turnosSelecionados = normalizarTurnosDisponibilidade(defaults?.turnos_disponibilidade)
  const segmentosOpcoes = segmentosEscola.length > 0 ? segmentosEscola : ['Geral']

  function toggleSegmentoAtuacao(segmento: string) {
    onSegmentosAtuacaoChange(
      segmentosAtuacao.includes(segmento)
        ? segmentosAtuacao.filter(s => s !== segmento)
        : [...segmentosAtuacao, segmento]
    )
  }

  return (
    <div className="grid grid-cols-2 gap-4">
      {showFoto && (
        <div className="col-span-2 flex items-center gap-4">
          {defaults?.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={defaults.avatar_url} alt="" className="w-16 h-16 rounded-full object-cover shrink-0" />
          ) : (
            <div className="w-16 h-16 rounded-full bg-elos-50 flex items-center justify-center text-lg text-elos-600 shrink-0">
              {iniciaisNome(defaults?.nome || '?')}
            </div>
          )}
          <div className="flex-1">
            <label className="label">Foto do professor</label>
            <input name="foto" type="file" accept="image/jpeg,image/png,image/webp" className="input pt-1.5 text-sm text-gray-500" />
          </div>
        </div>
      )}
      <div className="col-span-2">
        <label className="label">Nome *</label>
        <input name="nome" type="text" className="input" placeholder="Nome completo" defaultValue={defaults?.nome ?? ''} required />
      </div>
      <div className="col-span-2">
        <label className="label">E-mail *</label>
        <input name="email" type="email" className="input" placeholder="professor@escola.com" defaultValue={defaults?.email ?? ''} required />
        {emailHint && <p className="text-xs text-gray-400 mt-1">{emailHint}</p>}
      </div>
      <div>
        <label className="label">Telefone</label>
        <input
          name="telefone" type="tel" className="input" placeholder="(11) 99999-9999"
          defaultValue={defaults?.telefone ?? ''}
          onChange={e => { e.target.value = maskTelefone(e.target.value) }}
        />
      </div>
      <div>
        <label className="label">CPF</label>
        <input
          name="cpf" type="text" className="input" placeholder="000.000.000-00"
          defaultValue={defaults?.cpf ?? ''}
          onChange={e => { e.target.value = maskCpf(e.target.value) }}
        />
      </div>
      <div className={showDatas ? '' : 'col-span-2'}>
        <label className="label">Data de nascimento</label>
        <input name="data_nascimento" type="date" className="input" defaultValue={defaults?.data_nascimento ?? ''} />
      </div>
      <div className="col-span-2">
        <label className="label">Segmento de atuação</label>
        <div className="flex flex-wrap gap-2 mt-1">
          {segmentosOpcoes.map(segmento => {
            const checked = segmentosAtuacao.includes(segmento)
            return (
              <label
                key={segmento}
                className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 hover:border-elos-200 hover:bg-elos-50 cursor-pointer transition-colors has-[:checked]:border-elos-400 has-[:checked]:bg-elos-50"
              >
                <input
                  type="checkbox"
                  name="segmento_atuacao"
                  value={segmento}
                  checked={checked}
                  onChange={() => toggleSegmentoAtuacao(segmento)}
                  className="accent-elos-400"
                />
                <span className="text-sm text-gray-700">{segmento}</span>
              </label>
            )
          })}
        </div>
        <p className="text-xs text-gray-400 mt-1">Segmentos em que o professor pode lecionar — filtra as opções ao habilitar disciplinas.</p>
      </div>
      <div className="col-span-2">
        <label className="label">Disponibilidade de turno</label>
        <div className="flex flex-wrap gap-2 mt-1">
          {TURNOS_DISPONIBILIDADE.map(turno => {
            const checked = turnosSelecionados.includes(turno.value)
            return (
              <label
                key={turno.value}
                className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 hover:border-elos-200 hover:bg-elos-50 cursor-pointer transition-colors has-[:checked]:border-elos-400 has-[:checked]:bg-elos-50"
              >
                <input
                  type="checkbox"
                  name="turno_disponibilidade"
                  value={turno.value}
                  defaultChecked={checked}
                  className="accent-elos-400"
                />
                <span className="text-sm text-gray-700">{turno.label}</span>
              </label>
            )
          })}
        </div>
        <p className="text-xs text-gray-400 mt-1">Selecione um ou mais turnos em que o professor pode atuar.</p>
      </div>
      {showDatas ? (
        <>
          <div>
            <label className="label">Data de admissão</label>
            <input name="data_admissao" type="date" className="input" defaultValue={defaults?.data_admissao ?? ''} />
          </div>
          <div className="col-span-2">
            <label className="label">Data de desligamento</label>
            <input name="data_desligamento" type="date" className="input" defaultValue={defaults?.data_desligamento ?? ''} />
            <p className="text-xs text-gray-400 mt-1">
              Ao preencher o desligamento, o registro fica <span className="text-gray-600">Cancelado</span> e a situação <span className="text-gray-600">Inativa</span>.
            </p>
          </div>
        </>
      ) : (
        <div className="hidden">
          <input name="data_admissao" type="date" defaultValue={defaults?.data_admissao ?? ''} />
        </div>
      )}
      <div className="col-span-2">
        <label className="label">Observações</label>
        <textarea
          name="observacoes" rows={3} className="input" placeholder="Anotações internas sobre o professor…"
          defaultValue={defaults?.observacoes ?? ''}
        />
      </div>
    </div>
  )
}

// ── Disciplinas habilitadas ───────────────────────────────────────────────────
//
// Lista dos vínculos segmento × disciplina do professor. Cada linha tem botão
// de exclusão; o botão "Novo" abre um seletor de segmento + disciplinas do
// segmento. Os valores são enviados como inputs ocultos "disciplina_seg" no
// formato "Segmento::disciplina_id".

type Par = { segmento: string; disciplina_id: string }

function DisciplinasHabilitadas({
  todas,
  iniciais,
  segmentosDisponiveis,
}: {
  todas: DisciplinaDisp[]
  iniciais: Par[]
  segmentosDisponiveis: string[]
}) {
  const [pares, setPares] = useState<Par[]>(iniciais)
  const [novoAberto, setNovoAberto] = useState(false)
  const [novoSegmento, setNovoSegmento] = useState('')
  const [novasSelecionadas, setNovasSelecionadas] = useState<string[]>([])

  useEffect(() => {
    setPares(iniciais)
    setNovoAberto(false)
    setNovoSegmento('')
    setNovasSelecionadas([])
  }, [iniciais])

  const nomePorId = useMemo(() => {
    const m = new Map<string, string>()
    for (const d of todas) m.set(d.id, d.nome)
    return m
  }, [todas])

  const segmentos = segmentosDisponiveis

  // Disciplinas do segmento escolhido que ainda não estão habilitadas nele
  const disponiveisNoSegmento = useMemo(() => {
    if (!novoSegmento) return []
    return todas
      .filter(d =>
        (d.segmentos.length === 0 || d.segmentos.includes(novoSegmento)) &&
        !pares.some(p => p.segmento === novoSegmento && p.disciplina_id === d.id)
      )
      .sort((a, b) => a.nome.localeCompare(b.nome))
  }, [todas, novoSegmento, pares])

  function remover(par: Par) {
    setPares(prev => prev.filter(p => !(p.segmento === par.segmento && p.disciplina_id === par.disciplina_id)))
  }

  function adicionar() {
    if (!novoSegmento || novasSelecionadas.length === 0) return
    setPares(prev => [
      ...prev,
      ...novasSelecionadas.map(id => ({ segmento: novoSegmento, disciplina_id: id })),
    ])
    setNovasSelecionadas([])
    setNovoSegmento('')
    setNovoAberto(false)
  }

  function cancelar() {
    setNovoAberto(false)
    setNovoSegmento('')
    setNovasSelecionadas([])
  }

  const ordenados = [...pares].sort((a, b) =>
    (nomePorId.get(a.disciplina_id) ?? '').localeCompare(nomePorId.get(b.disciplina_id) ?? '') ||
    a.segmento.localeCompare(b.segmento)
  )

  return (
    <div className="space-y-3">
      {/* Inputs ocultos enviados no submit do form pai */}
      {pares.map(p => (
        <input
          key={`h-${p.segmento}-${p.disciplina_id}`}
          type="hidden"
          name="disciplina_seg"
          value={`${p.segmento}::${p.disciplina_id}`}
        />
      ))}

      <div className="space-y-2">
        <label className="label mb-0 block">Disciplinas habilitadas</label>
        {!novoAberto && (
          <button
            type="button"
            onClick={() => { setNovoAberto(true); setNovoSegmento(''); setNovasSelecionadas([]) }}
            className="btn-secondary btn-sm"
          >
            <i className="ti ti-plus text-sm" />
            Nova disciplina
          </button>
        )}
      </div>

      {ordenados.length === 0 ? (
        <p className="text-xs text-gray-400 italic border border-dashed border-gray-200 rounded-lg px-3 py-4 text-center">
          Nenhuma disciplina habilitada. Use o botão &ldquo;Nova disciplina&rdquo; para adicionar.
        </p>
      ) : (
        <div className="border border-gray-100 rounded-xl overflow-hidden">
          <div className="grid grid-cols-[180px_minmax(0,1fr)_auto] gap-3 bg-gray-50 border-b border-gray-100 px-4 py-3 text-xs uppercase tracking-wide text-gray-500">
            <span>Segmento</span>
            <span>Disciplina</span>
            <span className="text-right">Ação</span>
          </div>
          {ordenados.map(p => (
            <div key={`${p.segmento}-${p.disciplina_id}`} className="grid grid-cols-[180px_minmax(0,1fr)_auto] gap-3 px-4 py-3 items-center border-b border-gray-100 last:border-0">
              <span className="text-xs text-gray-500 truncate">{p.segmento || 'Geral'}</span>
              <span className="text-sm text-gray-700 truncate">{nomePorId.get(p.disciplina_id) ?? '(disciplina removida)'}</span>
              <button
                type="button"
                title="Excluir"
                onClick={() => remover(p)}
                className="p-1 text-gray-300 hover:text-red-500 rounded transition-colors justify-self-end"
              >
                <i className="ti ti-trash text-sm" />
              </button>
            </div>
          ))}
        </div>
      )}

      {novoAberto && segmentos.length === 0 && (
        <div className="bg-elos-50 rounded-xl px-4 py-4 space-y-3">
          <p className="text-xs text-gray-400 italic border border-dashed border-gray-200 rounded-lg bg-white px-3 py-4 text-center">
            Selecione ao menos um segmento em &ldquo;Segmento de atuação&rdquo; para habilitar disciplinas.
          </p>
          <button type="button" onClick={cancelar} className="btn-secondary btn-sm w-full">
            <i className="ti ti-x text-sm" />
            Cancelar
          </button>
        </div>
      )}

      {novoAberto && segmentos.length > 0 && (
        <div className="bg-elos-50 rounded-xl px-4 py-4 space-y-3">
          <div>
            <label className="label mb-1">Segmento</label>
            <select
              className="input bg-white"
              value={novoSegmento}
              onChange={e => { setNovoSegmento(e.target.value); setNovasSelecionadas([]) }}
            >
              <option value="">Selecionar segmento…</option>
              {segmentos.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div>
            <label className="label mb-1">Disciplinas</label>
            {novoSegmento ? (
              disponiveisNoSegmento.length === 0 ? (
                <p className="text-xs text-gray-400 italic rounded-lg border border-dashed border-gray-200 bg-white px-3 py-3">
                  Todas as disciplinas deste segmento já estão habilitadas.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white p-3">
                  {disponiveisNoSegmento.map(d => {
                    const checked = novasSelecionadas.includes(d.id)
                    return (
                      <label
                        key={d.id}
                        className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 hover:border-elos-200 hover:bg-elos-50 cursor-pointer transition-colors has-[:checked]:border-elos-400 has-[:checked]:bg-elos-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setNovasSelecionadas(prev =>
                              checked ? prev.filter(id => id !== d.id) : [...prev, d.id]
                            )
                          }}
                          className="accent-elos-400"
                        />
                        <span className="text-sm text-gray-700">{d.nome}</span>
                      </label>
                    )
                  })}
                </div>
              )
            ) : (
              <p className="text-xs text-gray-400 italic rounded-lg border border-dashed border-gray-200 bg-white px-3 py-3">
                Selecione um segmento para listar as disciplinas disponíveis.
              </p>
            )}
          </div>

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={cancelar} className="btn-secondary flex-1">
              <i className="ti ti-x text-sm" />
              Cancelar
            </button>
            <button
              type="button"
              onClick={adicionar}
              disabled={!novoSegmento || novasSelecionadas.length === 0}
              className="btn-primary flex-1 disabled:opacity-50"
            >
              <i className="ti ti-plus text-sm" />
              Adicionar {novasSelecionadas.length > 0 ? `(${novasSelecionadas.length})` : ''}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Formulários dos sheets ─────────────────────────────────────────────────────
//
// Cada sheet mantém seu próprio estado de "segmentos de atuação" — precisa
// viver acima de CamposPessoa e DisciplinasHabilitadas, que são irmãos no
// formulário, para filtrar o seletor de segmento ao habilitar disciplinas.

function FormNovoProfessor({
  disciplinas, segmentosEscola, isPending, sheetErro, onSubmit,
}: {
  disciplinas: DisciplinaDisp[]
  segmentosEscola: string[]
  isPending: boolean
  sheetErro: string | null
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void
}) {
  const [segmentosAtuacao, setSegmentosAtuacao] = useState<string[]>([])

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {sheetErro && <p className="text-sm text-red-500 bg-red-50 rounded-lg px-3 py-2">{sheetErro}</p>}
      <CamposPessoa
        showDatas
        segmentosEscola={segmentosEscola}
        segmentosAtuacao={segmentosAtuacao}
        onSegmentosAtuacaoChange={setSegmentosAtuacao}
      />
      <DisciplinasHabilitadas
        todas={disciplinas}
        iniciais={[]}
        segmentosDisponiveis={segmentosAtuacao}
      />
      <button type="submit" disabled={isPending} className="btn-primary w-full">
        {isPending ? 'Salvando…' : 'Salvar'}
      </button>
    </form>
  )
}

function FormEditarProfessor({
  professor, disciplinas, segmentosEscola, isPending, sheetErro, onSubmit,
}: {
  professor: Professor
  disciplinas: DisciplinaDisp[]
  segmentosEscola: string[]
  isPending: boolean
  sheetErro: string | null
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void
}) {
  const [segmentosAtuacao, setSegmentosAtuacao] = useState<string[]>(
    normalizarSegmentosAtuacao(professor.segmentos_atuacao)
  )

  // Estável entre re-renders (ex.: ao alternar segmento de atuação) — se fosse
  // recriado a cada render, o useEffect de DisciplinasHabilitadas resetaria as
  // disciplinas que o usuário acabou de adicionar antes de salvar.
  const iniciais = useMemo(
    () => professor.disciplinas.map(d => ({ disciplina_id: d.id, segmento: d.segmento })),
    [professor.disciplinas]
  )

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {sheetErro && <p className="text-sm text-red-500 bg-red-50 rounded-lg px-3 py-2">{sheetErro}</p>}
      <input type="hidden" name="professor_id" value={professor.id} />
      <CamposPessoa
        showDatas
        emailHint="O e-mail é o login de acesso. Ao alterá-lo, o professor passa a entrar no app com o novo e-mail (a senha não muda)."
        defaults={{
          nome:              professor.nome,
          email:             professor.email,
          telefone:          professor.telefone ?? '',
          cpf:               professor.cpf ?? '',
          data_nascimento:   professor.data_nascimento ?? '',
          data_admissao:     professor.data_admissao ?? '',
          data_desligamento: professor.data_desligamento ?? '',
          turnos_disponibilidade: professor.turnos_disponibilidade ?? [],
          avatar_url:        professor.avatar_url,
          observacoes:       professor.observacoes ?? '',
        }}
        segmentosEscola={segmentosEscola}
        segmentosAtuacao={segmentosAtuacao}
        onSegmentosAtuacaoChange={setSegmentosAtuacao}
      />
      <DisciplinasHabilitadas
        todas={disciplinas}
        iniciais={iniciais}
        segmentosDisponiveis={segmentosAtuacao}
      />
      <button type="submit" disabled={isPending} className="btn-primary w-full">
        {isPending ? 'Salvando…' : 'Salvar alterações'}
      </button>
    </form>
  )
}

function FormEditarConvite({
  convite, disciplinas, segmentosEscola, isPending, sheetErro, onSubmit,
}: {
  convite: Convite
  disciplinas: DisciplinaDisp[]
  segmentosEscola: string[]
  isPending: boolean
  sheetErro: string | null
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void
}) {
  const [segmentosAtuacao, setSegmentosAtuacao] = useState<string[]>([])

  const iniciais = useMemo(
    () => convite.disciplinas_ids.map(id => ({ disciplina_id: id, segmento: '' })),
    [convite.disciplinas_ids]
  )

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {sheetErro && <p className="text-sm text-red-500 bg-red-50 rounded-lg px-3 py-2">{sheetErro}</p>}
      <input type="hidden" name="convite_id" value={convite.id} />
      <CamposPessoa
        showFoto={false}
        defaults={{
          nome:  convite.nome ?? '',
          email: convite.email,
        }}
        segmentosEscola={segmentosEscola}
        segmentosAtuacao={segmentosAtuacao}
        onSegmentosAtuacaoChange={setSegmentosAtuacao}
      />
      <DisciplinasHabilitadas
        todas={disciplinas}
        iniciais={iniciais}
        segmentosDisponiveis={segmentosAtuacao}
      />
      <button type="submit" disabled={isPending} className="btn-primary w-full">
        {isPending ? 'Salvando…' : 'Salvar alterações'}
      </button>
    </form>
  )
}

// ── Tipo de entrada combinada ─────────────────────────────────────────────────

type Entrada =
  | { tipo: 'professor'; professor: Professor; registro: string; situacao: string; nome: string; email: string }
  | { tipo: 'convite';   convite: Convite;     registro: string; situacao: string; nome: string; email: string }

// ── Componente principal ──────────────────────────────────────────────────────

export function ProfessoresClient({
  professores,
  convitesSemPerfil,
  disciplinas,
  segmentosEscola,
  subtitle,
}: {
  professores: Professor[]
  convitesSemPerfil: Convite[]
  disciplinas: DisciplinaDisp[]
  segmentosEscola: string[]
  subtitle: string
}) {
  const [busca, setBusca]                   = useState('')
  const [filtroRegistro, setFiltroRegistro] = useState('todos')
  const [filtroSituacao, setFiltroSituacao] = useState('ativo')
  const [sheet, setSheet]                = useState<Sheet>(null)
  const [sheetErro, setSheetErro]        = useState<string | null>(null)
  const [isPending, startTransition]     = useTransition()

  function submitSheet(action: (fd: FormData) => Promise<unknown>, e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setSheetErro(null)
    startTransition(async () => {
      const result = await action(fd) as any
      if (result?.error) {
        setSheetErro(result.error)
        return
      }
      setSheet(null)
    })
  }

  const entradas = useMemo((): Entrada[] => {
    const profs: Entrada[] = professores.map(p => ({
      tipo: 'professor',
      professor: p,
      registro: p.status_registro,
      situacao: p.ativo ? 'ativo' : 'inativo',
      nome: p.nome,
      email: p.email,
    }))

    const convs: Entrada[] = convitesSemPerfil.map(c => ({
      tipo: 'convite',
      convite: c,
      registro: !c.enviado ? 'registrado' : 'convidado',
      situacao: 'ativo',
      nome: c.nome ?? '',
      email: c.email,
    }))

    return [...profs, ...convs].filter(e => {
      const text = busca.toLowerCase()
      const textMatch = !busca ||
        e.nome.toLowerCase().includes(text) ||
        e.email.toLowerCase().includes(text)
      const registroMatch = filtroRegistro === 'todos' || e.registro === filtroRegistro
      const situacaoMatch = filtroSituacao === 'todos' || e.situacao === filtroSituacao
      return textMatch && registroMatch && situacaoMatch
    })
  }, [professores, convitesSemPerfil, busca, filtroRegistro, filtroSituacao])

  const nAtivos      = professores.filter(p => p.ativo).length
  const nInativos    = professores.filter(p => !p.ativo).length
  const nRegistrados = professores.filter(p => p.status_registro === 'registrado').length + convitesSemPerfil.filter(c => !c.enviado).length
  const nConvidados  = professores.filter(p => p.status_registro === 'convidado').length + convitesSemPerfil.filter(c => c.enviado).length

  const resumo = [
    nAtivos      > 0 ? `${nAtivos} ativo${nAtivos !== 1 ? 's' : ''}`                 : null,
    nInativos    > 0 ? `${nInativos} inativo${nInativos !== 1 ? 's' : ''}`           : null,
    nRegistrados > 0 ? `${nRegistrados} registrado${nRegistrados !== 1 ? 's' : ''}` : null,
    nConvidados  > 0 ? `${nConvidados} convidado${nConvidados !== 1 ? 's' : ''}`     : null,
  ].filter(Boolean).join(' · ')

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Professores</h1>
          <p className="text-sm text-gray-400 mt-0.5">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => { setSheetErro(null); setSheet({ tipo: 'novo' }) }}
          className="btn-primary"
        >
          <i className="ti ti-user-plus text-sm" />
          Novo professor
        </button>
      </div>

      <div className="page-body space-y-4">
        {/* Busca e filtros */}
        <div className="flex gap-3">
          <div className="relative flex-1">
            <i className="ti ti-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none text-sm" />
            <input
              type="text"
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder="Buscar por nome ou e-mail…"
              className="input pl-9"
            />
            {busca && (
              <button type="button" onClick={() => setBusca('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                <i className="ti ti-x text-sm" />
              </button>
            )}
          </div>

          <select value={filtroRegistro} onChange={e => setFiltroRegistro(e.target.value)} className="input w-44 shrink-0" title="Situação do registro">
            <option value="todos">Registro: todos</option>
            <option value="registrado">Registrado</option>
            <option value="convidado">Convidado</option>
            <option value="habilitado">Habilitado</option>
            <option value="cancelado">Cancelado</option>
          </select>
          <select value={filtroSituacao} onChange={e => setFiltroSituacao(e.target.value)} className="input w-40 shrink-0" title="Status do cadastro">
            <option value="ativo">Ativo</option>
            <option value="inativo">Inativo</option>
            <option value="todos">Status: todos</option>
          </select>
        </div>

        {resumo && <p className="text-xs text-gray-400">{resumo}</p>}

        {/* Lista */}
        <div className="card overflow-hidden">
          {entradas.length === 0 ? (
            <div className="py-12 text-center">
              <i className="ti ti-chalkboard text-3xl text-gray-200 block mb-2" />
              <p className="text-sm text-gray-500 font-medium">
                {busca || filtroRegistro !== 'todos' || filtroSituacao !== 'ativo' ? 'Nenhum resultado para este filtro.' : 'Nenhum professor cadastrado ainda.'}
              </p>
              {!busca && filtroRegistro === 'todos' && filtroSituacao === 'ativo' && (
                <p className="text-xs text-gray-400 mt-1">Use o botão &ldquo;Novo professor&rdquo; para adicionar o primeiro.</p>
              )}
            </div>
          ) : entradas.map(e =>
            e.tipo === 'professor'
              ? <ProfessorRow
                  key={e.professor.id}
                  p={e.professor}
                  isPending={isPending}
                  onEditar={() => { setSheetErro(null); setSheet({ tipo: 'editar-professor', professor: e.professor }) }}
                />
              : <ConviteRow
                  key={e.convite.id}
                  c={e.convite}
                  onEditar={() => { setSheetErro(null); setSheet({ tipo: 'editar-convite', convite: e.convite }) }}
                />
          )}
        </div>
      </div>

      {/* ── Sheet: Novo professor ────────────────────────────────────────────── */}
      {sheet?.tipo === 'novo' && (
        <Sheet
          title="Novo professor"
          subtitle="Preencha os dados — o convite pode ser enviado depois"
          onClose={() => setSheet(null)}
        >
          <FormNovoProfessor
            disciplinas={disciplinas}
            segmentosEscola={segmentosEscola}
            isPending={isPending}
            sheetErro={sheetErro}
            onSubmit={e => submitSheet(cadastrarProfessorForm, e)}
          />
        </Sheet>
      )}

      {/* ── Sheet: Editar professor ──────────────────────────────────────────── */}
      {sheet?.tipo === 'editar-professor' && (
        <Sheet
          title={sheet.professor.nome}
          subtitle="Editar dados e disciplinas"
          onClose={() => setSheet(null)}
        >
          <FormEditarProfessor
            professor={sheet.professor}
            disciplinas={disciplinas}
            segmentosEscola={segmentosEscola}
            isPending={isPending}
            sheetErro={sheetErro}
            onSubmit={e => submitSheet(editarProfessorForm, e)}
          />
        </Sheet>
      )}

      {/* ── Sheet: Editar registro/convite sem perfil ────────────────────────── */}
      {sheet?.tipo === 'editar-convite' && (
        <Sheet
          title={sheet.convite.nome ?? sheet.convite.email}
          subtitle="Editar dados"
          onClose={() => setSheet(null)}
        >
          <FormEditarConvite
            convite={sheet.convite}
            disciplinas={disciplinas}
            segmentosEscola={segmentosEscola}
            isPending={isPending}
            sheetErro={sheetErro}
            onSubmit={e => submitSheet(editarConviteProfessorForm, e)}
          />
        </Sheet>
      )}
    </>
  )
}
