'use client'

import { useState, useEffect, useRef } from 'react'
import {
  listarContatosPossiveis,
  buscarResponsaveisDaTurma,
  criarCanalIndividual,
  criarGrupo,
  criarTransmissaoAvancada,
  listarAlunosEResponsaveis,
} from '@/modules/chat/actions'
import type { AlunoChat, ResponsavelChat } from '@/domain/types'
import { iniciaisNome } from '@/lib/utils'
import {
  PERFIL_LABEL,
  PERFIL_GRUPO_LABEL,
  PERFIL_ORDEM,
  SETOR_ICON,
} from '@/lib/constants'

type Contato    = { id: string; nome: string; avatar_url?: string; perfil: string }
type Setor      = { id: string; nome: string; icone: string; slug: string; canal_id?: string }
type Turma      = { id: string; nome: string; serie: string; segmento: string; ano_letivo_id?: string }
type AnoLetivo  = { id: string; ano: number }
type AlvoTx     = 'setor' | 'turma' | 'segmento' | 'serie' | 'membros'
type Modo       = 'conversa' | 'grupo' | 'transmissao' | 'alunos'

interface Props {
  perfilAtual: { id: string; nome: string; perfil: string } | null
  onClose: () => void
  onCanalAberto: (id: string) => void
}

const PERFIS_ADMIN = ['diretor', 'coordenador', 'secretaria']

// ── Grupos de perfil para filtros ────────────────────────────────────────────
const PERFIS_GESTAO       = ['diretor', 'coordenador', 'secretaria']
const PERFIS_PROFESSORES  = ['professor']
const PERFIS_FUNCIONARIOS = ['porteiro', 'biblioteca', 'cantina']

// ── Componente auxiliar: chip de filtro ───────────────────────────────────────
function FiltroChip({ label, icon, ativo, onClick }: {
  label: string; icon: string; ativo: boolean; onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border transition-colors
        ${ativo
          ? 'bg-elos-50 border-elos-400 text-elos-600'
          : 'border-gray-200 text-gray-400 hover:border-gray-300 hover:text-gray-500'}`}
    >
      <span className={`${icon} text-xs`} />
      {label}
    </button>
  )
}

// ── Componente auxiliar: avatar de contato ─────────────────────────────────────
function Avatar({ c }: { c: Contato }) {
  return (
    <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center text-xs text-gray-500 font-medium shrink-0 overflow-hidden">
      {c.avatar_url
        ? <img src={c.avatar_url} className="w-full h-full object-cover" alt="" />
        : iniciaisNome(c.nome)
      }
    </div>
  )
}

// ── Componente auxiliar: botão de contato ─────────────────────────────────────
function ContatoBtn({
  c, onClick, disabled, trailing,
}: {
  c: Contato
  onClick: () => void
  disabled?: boolean
  trailing?: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors disabled:opacity-50"
    >
      <Avatar c={c} />
      <div className="flex-1 text-left min-w-0">
        <p className="text-xs text-gray-700 truncate">{c.nome}</p>
        <p className="text-[11px] text-gray-400">{PERFIL_LABEL[c.perfil] ?? c.perfil}</p>
      </div>
      {trailing ?? <span className="ti ti-chevron-right text-gray-300 text-sm" />}
    </button>
  )
}

// ── Componente auxiliar: checkbox de membro ───────────────────────────────────
function MembroCheck({
  c, selecionado, onToggle,
}: {
  c: Contato
  selecionado: boolean
  onToggle: () => void
}) {
  return (
    <button
      onClick={onToggle}
      className={`w-full flex items-center gap-3 px-4 py-2.5 transition-colors
        ${selecionado ? 'bg-elos-50' : 'hover:bg-gray-50'}`}
    >
      <Avatar c={c} />
      <div className="flex-1 text-left min-w-0">
        <p className="text-xs text-gray-700 truncate">{c.nome}</p>
        <p className="text-[11px] text-gray-400">{PERFIL_LABEL[c.perfil] ?? c.perfil}</p>
      </div>
      <div className={`w-4.5 h-4.5 rounded border-2 flex items-center justify-center shrink-0 transition-colors
        ${selecionado ? 'bg-elos-400 border-elos-400' : 'border-gray-300'}`}>
        {selecionado && <span className="ti ti-check text-white text-[10px]" />}
      </div>
    </button>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

export function NovaConversa({ perfilAtual, onClose, onCanalAberto }: Props) {
  const [carregando, setCarregando]   = useState(true)
  const [modo, setModo]               = useState<Modo>('conversa')
  const [contatos, setContatos]       = useState<Contato[]>([])
  const [setores, setSetores]         = useState<Setor[]>([])
  const [turmas, setTurmas]           = useState<Turma[]>([])
  const [anosLetivos, setAnosLetivos] = useState<AnoLetivo[]>([])
  const [abrindo, setAbrindo]         = useState<string | null>(null)

  // ── Conversa ────────────────────────────────────────────────────────────────
  const [busca, setBusca]             = useState('')

  // ── Grupo ────────────────────────────────────────────────────────────────────
  const [nomeGrupo, setNomeGrupo]     = useState('')
  const [membrosGrupo, setMembrosGrupo] = useState<string[]>([])
  const [buscaGrupo, setBuscaGrupo]   = useState('')
  const [criandoGrupo, setCriandoGrupo] = useState(false)
  const [erroGrupo, setErroGrupo]     = useState('')

  // ── Filtros de tipo de contato ────────────────────────────────────────────────
  const [filtroGestao, setFiltroGestao]               = useState(true)
  const [filtroProfessores, setFiltroProfessores]     = useState(true)
  const [filtroFuncionarios, setFiltroFuncionarios]   = useState(true)
  const [filtroResp, setFiltroResp]                   = useState(false)
  const [turmaRespId, setTurmaRespId]                 = useState('')
  const [responsaveisTurma, setResponsaveisTurma]     = useState<Contato[]>([])
  const [carregandoResp, setCarregandoResp]           = useState(false)

  // ── Alunos e Responsáveis ────────────────────────────────────────────────────
  const [alunos, setAlunos]                   = useState<AlunoChat[]>([])
  const [responsaveis, setResponsaveis]       = useState<ResponsavelChat[]>([])
  const [carregandoAlunos, setCarregandoAlunos] = useState(false)
  const [buscaAlunos, setBuscaAlunos]         = useState('')
  const [filtroSerie, setFiltroSerie]         = useState('')
  const [filtroTurma, setFiltroTurma]         = useState('')

  // ── Transmissão ──────────────────────────────────────────────────────────────
  const [alvoTx, setAlvoTx]           = useState<AlvoTx>('turma')
  const [setorTxSlug, setSetorTxSlug] = useState('')
  const [turmaTxId, setTurmaTxId]     = useState('')
  const [segmentoTx, setSegmentoTx]   = useState('')
  const [serieTx, setSerieTx]         = useState('')
  const [anoLetivoTxId, setAnoLetivoTxId] = useState('')
  const [nomeTx, setNomeTx]           = useState('')
  const [membrosTx, setMembrosTx]     = useState<string[]>([])
  const [buscaTx, setBuscaTx]         = useState('')
  const [criandoTx, setCriandoTx]     = useState(false)
  const [erroTx, setErroTx]           = useState('')

  const inputRef             = useRef<HTMLInputElement>(null)
  const alunosCarregadosRef  = useRef(false)
  const isAdmin  = PERFIS_ADMIN.includes(perfilAtual?.perfil ?? '')
  const isStaff  = !['aluno', 'responsavel'].includes(perfilAtual?.perfil ?? '')

  useEffect(() => {
    if (modo !== 'alunos' || alunosCarregadosRef.current) return
    alunosCarregadosRef.current = true
    setCarregandoAlunos(true)
    listarAlunosEResponsaveis().then(res => {
      setAlunos(res.alunos)
      setResponsaveis(res.responsaveis)
      setCarregandoAlunos(false)
    })
  }, [modo])

  useEffect(() => {
    listarContatosPossiveis().then(res => {
      const r = res as any
      setContatos(r.contatos || [])
      setSetores(r.setores   || [])
      setTurmas(r.turmas     || [])
      setAnosLetivos(r.anosLetivos || [])
      setCarregando(false)
      setTimeout(() => inputRef.current?.focus(), 50)
    })
  }, [])

  // Carrega responsáveis da turma selecionada (filtro Pais e Resp.)
  useEffect(() => {
    if (!filtroResp || !turmaRespId) {
      setResponsaveisTurma([])
      return
    }
    setCarregandoResp(true)
    buscarResponsaveisDaTurma(turmaRespId).then(data => {
      setResponsaveisTurma((data || []) as Contato[])
      setCarregandoResp(false)
    })
  }, [filtroResp, turmaRespId])

  // ── Dados derivados ──────────────────────────────────────────────────────────
  const contatosSemMim = contatos.filter(c => c.id !== perfilAtual?.id)

  // Contatos visíveis com base nos chips ativos + responsáveis da turma
  const contatosVisiveis: Contato[] = [
    ...(filtroGestao       ? contatosSemMim.filter(c => PERFIS_GESTAO.includes(c.perfil))       : []),
    ...(filtroProfessores  ? contatosSemMim.filter(c => PERFIS_PROFESSORES.includes(c.perfil))  : []),
    ...(filtroFuncionarios ? contatosSemMim.filter(c => PERFIS_FUNCIONARIOS.includes(c.perfil)) : []),
    ...(filtroResp && turmaRespId ? responsaveisTurma.filter(r => r.id !== perfilAtual?.id) : []),
  ]

  // Mapa de todos os contatos possíveis para lookup por id (chips selecionados em grupo)
  const todosPorId = new Map<string, Contato>([
    ...contatosSemMim.map(c => [c.id, c] as [string, Contato]),
    ...responsaveisTurma.map(c => [c.id, c] as [string, Contato]),
  ])

  const segmentos = Array.from(new Set(turmas.map(t => t.segmento))).sort()
  const series    = Array.from(new Set(turmas.map(t => t.serie))).sort()

  // Grupos de perfil para a lista de conversas
  function gruposPorPerfil(lista: Contato[]) {
    return (PERFIL_ORDEM as readonly string[])
      .map(p => ({
        perfil: p,
        label:  PERFIL_GRUPO_LABEL[p] ?? p,
        itens:  lista.filter(c => c.perfil === p),
      }))
      .filter(g => g.itens.length > 0)
  }

  // Grupos alfabéticos por primeira letra do nome (para o picker de grupo)
  function gruposPorLetra(lista: Contato[]) {
    const sorted = [...lista].sort((a, b) =>
      a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' })
    )
    const map = new Map<string, Contato[]>()
    for (const c of sorted) {
      const letra = c.nome[0]?.toUpperCase() ?? '#'
      if (!map.has(letra)) map.set(letra, [])
      map.get(letra)!.push(c)
    }
    return Array.from(map.entries()).map(([letra, itens]) => ({ letra, itens }))
  }

  // ── Ações: conversa ──────────────────────────────────────────────────────────
  async function abrirIndividual(userId: string) {
    setAbrindo(userId)
    const res = await criarCanalIndividual(userId, 'geral')
    if ('canal_id' in res && res.canal_id) onCanalAberto(res.canal_id)
    setAbrindo(null)
  }

  async function abrirIndividualAlunoResp(userId: string, setor: 'aluno' | 'responsavel') {
    setAbrindo(userId)
    const res = await criarCanalIndividual(userId, setor)
    if ('canal_id' in res && res.canal_id) onCanalAberto(res.canal_id)
    setAbrindo(null)
  }

  function abrirSetor(canalId?: string) {
    if (canalId) onCanalAberto(canalId)
  }

  // ── Ações: grupo ─────────────────────────────────────────────────────────────
  function toggleGrupo(id: string) {
    setMembrosGrupo(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  async function handleCriarGrupo() {
    setErroGrupo('')
    if (!nomeGrupo.trim()) { setErroGrupo('Informe o nome do grupo'); return }
    if (!membrosGrupo.length) { setErroGrupo('Selecione ao menos um membro'); return }
    setCriandoGrupo(true)
    const res = await criarGrupo(nomeGrupo, membrosGrupo)
    if ('error' in res) { setErroGrupo(res.error!); setCriandoGrupo(false); return }
    onCanalAberto((res as any).canal_id)
  }

  // ── Ações: transmissão ────────────────────────────────────────────────────────
  function toggleTx(id: string) {
    setMembrosTx(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  async function handleCriarTransmissao() {
    setErroTx('')
    let alvo: Parameters<typeof criarTransmissaoAvancada>[0]

    switch (alvoTx) {
      case 'setor':
        if (!setorTxSlug) { setErroTx('Selecione um setor'); return }
        alvo = { tipo: 'setor', setorSlug: setorTxSlug }
        break
      case 'turma':
        if (!turmaTxId) { setErroTx('Selecione uma turma'); return }
        alvo = { tipo: 'turma', turmaId: turmaTxId }
        break
      case 'segmento':
        if (!segmentoTx) { setErroTx('Selecione um segmento'); return }
        alvo = { tipo: 'segmento', segmento: segmentoTx }
        break
      case 'serie':
        if (!serieTx) { setErroTx('Selecione uma série'); return }
        alvo = { tipo: 'serie', serie: serieTx, anoLetivoId: anoLetivoTxId || undefined }
        break
      case 'membros':
        if (!nomeTx.trim())    { setErroTx('Informe o nome da transmissão'); return }
        if (!membrosTx.length) { setErroTx('Selecione ao menos um destinatário'); return }
        alvo = { tipo: 'membros', nome: nomeTx, membrosIds: membrosTx }
        break
      default:
        return
    }

    setCriandoTx(true)
    const res = await criarTransmissaoAvancada(alvo)
    if ('error' in res) { setErroTx((res as any).error); setCriandoTx(false); return }
    onCanalAberto((res as any).canal_id)
  }

  // ── Barra de filtros de tipo de contato (reutilizada em conversa/grupo/tx) ──
  const barraFiltros = (
    <div className="px-4 py-2.5 border-b border-gray-50 shrink-0">
      <div className="flex flex-wrap gap-1.5">
        <FiltroChip label="Gestão"       icon="ti-briefcase"        ativo={filtroGestao}       onClick={() => setFiltroGestao(v => !v)} />
        <FiltroChip label="Professores"  icon="ti-school"           ativo={filtroProfessores}  onClick={() => setFiltroProfessores(v => !v)} />
        <FiltroChip label="Funcionários" icon="ti-users"            ativo={filtroFuncionarios} onClick={() => setFiltroFuncionarios(v => !v)} />
        {isAdmin && (
          <FiltroChip label="Pais e Resp." icon="ti-heart-handshake" ativo={filtroResp} onClick={() => { setFiltroResp(v => !v); setTurmaRespId('') }} />
        )}
      </div>
      {filtroResp && isAdmin && turmas.length > 0 && (
        <div className="mt-2">
          <select
            value={turmaRespId}
            onChange={e => setTurmaRespId(e.target.value)}
            className="input w-full text-xs"
          >
            <option value="">Selecione a turma dos responsáveis…</option>
            {segmentos.map(seg => (
              <optgroup key={seg} label={seg}>
                {turmas.filter(t => t.segmento === seg).map(t => (
                  <option key={t.id} value={t.id}>{t.serie} {t.nome}</option>
                ))}
              </optgroup>
            ))}
          </select>
          {carregandoResp && (
            <p className="text-[11px] text-gray-400 mt-1.5 flex items-center gap-1">
              <span className="ti ti-loader-2 animate-spin text-xs" />
              Carregando responsáveis…
            </p>
          )}
          {!carregandoResp && filtroResp && turmaRespId && responsaveisTurma.length === 0 && (
            <p className="text-[11px] text-gray-400 mt-1.5">Nenhum responsável encontrado nesta turma.</p>
          )}
        </div>
      )}
    </div>
  )

  // ── Abas de modo ─────────────────────────────────────────────────────────────
  type ModoConfig = { key: Modo; label: string; icone: string }
  const MODOS: ModoConfig[] = [
    { key: 'conversa',    label: 'Chat',        icone: 'ti-message-circle' },
    { key: 'grupo',       label: 'Grupo',       icone: 'ti-users'          },
    ...(isAdmin  ? [{ key: 'transmissao' as Modo, label: 'Transmissão', icone: 'ti-speakerphone' }] : []),
    ...(isStaff  ? [{ key: 'alunos'      as Modo, label: 'Alunos',      icone: 'ti-backpack'     }] : []),
  ]

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/25 backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="bg-white rounded-t-2xl md:rounded-2xl w-full max-w-sm shadow-2xl flex flex-col max-h-[85vh] animate-in slide-in-from-bottom md:zoom-in-95 duration-150">

        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-3.5 border-b border-gray-100 shrink-0">
          <h3 className="flex-1 text-sm font-medium text-gray-800">Nova conversa</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400">
            <span className="ti ti-x text-base" />
          </button>
        </div>

        {/* Abas de modo */}
        <div className="flex border-b border-gray-100 shrink-0">
          {MODOS.map(m => (
            <button
              key={m.key}
              onClick={() => setModo(m.key)}
              className={`flex-1 flex items-center justify-center gap-1 py-2.5 text-xs transition-colors
                ${modo === m.key
                  ? 'text-elos-400 border-b-2 border-elos-400 font-medium'
                  : 'text-gray-400 hover:text-gray-600'}`}
            >
              <span className={`${m.icone} text-sm`} />
              {m.label}
            </button>
          ))}
        </div>

        {/* Conteúdo */}
        <div className="flex-1 overflow-y-auto min-h-0">
          {carregando && (
            <div className="flex items-center justify-center py-10 text-gray-300">
              <span className="ti ti-loader-2 animate-spin text-2xl" />
            </div>
          )}

          {/* ══ MODO CONVERSA ══════════════════════════════════════════════════ */}
          {!carregando && modo === 'conversa' && (
            <>
              {/* Filtros de tipo */}
              {barraFiltros}

              {/* Busca */}
              <div className="px-4 py-2.5 border-b border-gray-50 shrink-0">
                <div className="relative">
                  <span className="ti ti-search absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-300 text-sm pointer-events-none" />
                  <input
                    ref={inputRef}
                    type="text"
                    placeholder="Buscar pessoa…"
                    value={busca}
                    onChange={e => setBusca(e.target.value)}
                    className="input text-xs py-1.5 pl-7 w-full"
                  />
                </div>
              </div>

              {/* Setores (sem busca) */}
              {!busca && setores.length > 0 && (
                <section>
                  <p className="px-4 pt-3 pb-1 text-[10px] font-medium text-gray-400 uppercase tracking-wider">
                    Setores
                  </p>
                  {setores.map(s => (
                    <button
                      key={s.id}
                      onClick={() => abrirSetor(s.canal_id)}
                      disabled={!s.canal_id}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors disabled:opacity-50"
                    >
                      <div className="w-9 h-9 rounded-full bg-elos-50 flex items-center justify-center shrink-0">
                        <span className={`${s.icone || SETOR_ICON[s.slug] || 'ti-users'} text-base text-elos-400`} />
                      </div>
                      <span className="text-xs text-gray-700 flex-1 text-left">{s.nome}</span>
                      <span className="ti ti-chevron-right text-gray-300 text-sm" />
                    </button>
                  ))}
                </section>
              )}

              {/* Pessoas agrupadas por perfil */}
              {!busca ? (
                gruposPorPerfil(contatosVisiveis).map(grupo => (
                  <section key={grupo.perfil}>
                    <p className="px-4 pt-3 pb-1 text-[10px] font-medium text-gray-400 uppercase tracking-wider">
                      {grupo.label}
                    </p>
                    {grupo.itens.map(c => (
                      <ContatoBtn
                        key={c.id}
                        c={c}
                        onClick={() => abrirIndividual(c.id)}
                        disabled={abrindo === c.id}
                        trailing={abrindo === c.id
                          ? <span className="ti ti-loader-2 animate-spin text-elos-400 text-sm" />
                          : undefined
                        }
                      />
                    ))}
                  </section>
                ))
              ) : (
                <section>
                  <p className="px-4 pt-3 pb-1 text-[10px] font-medium text-gray-400 uppercase tracking-wider">
                    Resultados
                  </p>
                  {contatosVisiveis
                    .filter(c => c.nome.toLowerCase().includes(busca.toLowerCase()))
                    .map(c => (
                      <ContatoBtn
                        key={c.id}
                        c={c}
                        onClick={() => abrirIndividual(c.id)}
                        disabled={abrindo === c.id}
                        trailing={abrindo === c.id
                          ? <span className="ti ti-loader-2 animate-spin text-elos-400 text-sm" />
                          : undefined
                        }
                      />
                    ))}
                  {!contatosVisiveis.some(c => c.nome.toLowerCase().includes(busca.toLowerCase())) && (
                    <p className="p-6 text-center text-xs text-gray-400">Nenhuma pessoa encontrada.</p>
                  )}
                </section>
              )}

              <div className="h-4" />
            </>
          )}

          {/* ══ MODO GRUPO ═════════════════════════════════════════════════════ */}
          {!carregando && modo === 'grupo' && (
            <div className="flex flex-col gap-0">
              {/* Nome */}
              <div className="px-4 py-3 border-b border-gray-50">
                <input
                  type="text"
                  placeholder="Nome do grupo…"
                  value={nomeGrupo}
                  onChange={e => setNomeGrupo(e.target.value)}
                  className="input w-full"
                />
              </div>

              {/* Filtros de tipo */}
              {barraFiltros}

              {/* Busca de membros */}
              <div className="px-4 py-2 border-b border-gray-50">
                <div className="relative">
                  <span className="ti ti-search absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-300 text-sm pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Buscar membro…"
                    value={buscaGrupo}
                    onChange={e => setBuscaGrupo(e.target.value)}
                    className="input text-xs py-1.5 pl-7 w-full"
                  />
                </div>
              </div>

              {/* Selecionados — chips removíveis */}
              {membrosGrupo.length > 0 && (
                <div className="px-4 py-2 border-b border-elos-100 bg-elos-50">
                  <div className="flex flex-wrap gap-1.5">
                    {membrosGrupo.map(id => {
                      const c = todosPorId.get(id)
                      if (!c) return null
                      return (
                        <button
                          key={id}
                          onClick={() => toggleGrupo(id)}
                          className="flex items-center gap-1 bg-white border border-elos-200 rounded-full pl-2 pr-1.5 py-0.5 text-[11px] text-elos-600 hover:border-red-300 hover:text-red-500 transition-colors"
                        >
                          {iniciaisNome(c.nome)}
                          <span className="ti ti-x text-[10px]" />
                        </button>
                      )
                    })}
                  </div>
                  <p className="text-[10px] text-elos-500 mt-1">
                    {membrosGrupo.length} {membrosGrupo.length > 1 ? 'selecionados' : 'selecionado'} · toque para remover
                  </p>
                </div>
              )}

              {/* Lista com checkbox */}
              {(() => {
                const filtrados = contatosVisiveis.filter(c =>
                  !buscaGrupo || c.nome.toLowerCase().includes(buscaGrupo.toLowerCase())
                )

                if (filtrados.length === 0) {
                  return (
                    <p className="p-6 text-center text-xs text-gray-400">
                      {buscaGrupo ? 'Nenhuma pessoa encontrada.' : 'Nenhuma pessoa disponível.'}
                    </p>
                  )
                }

                if (buscaGrupo) {
                  return (
                    <section>
                      <p className="px-4 pt-3 pb-1 text-[10px] font-medium text-gray-400 uppercase tracking-wider">
                        Resultados
                      </p>
                      {filtrados.map(c => (
                        <MembroCheck
                          key={c.id}
                          c={c}
                          selecionado={membrosGrupo.includes(c.id)}
                          onToggle={() => toggleGrupo(c.id)}
                        />
                      ))}
                    </section>
                  )
                }

                return gruposPorLetra(filtrados).map(g => (
                  <section key={g.letra}>
                    <p className="px-4 pt-3 pb-1 text-[10px] font-medium text-gray-400 uppercase tracking-wider flex items-center gap-2">
                      <span className="w-5 h-5 rounded bg-gray-100 flex items-center justify-center text-[10px] text-gray-500 shrink-0">
                        {g.letra}
                      </span>
                    </p>
                    {g.itens.map(c => (
                      <MembroCheck
                        key={c.id}
                        c={c}
                        selecionado={membrosGrupo.includes(c.id)}
                        onToggle={() => toggleGrupo(c.id)}
                      />
                    ))}
                  </section>
                ))
              })()}

              <div className="h-2" />

              {/* Rodapé */}
              <div className="sticky bottom-0 bg-white border-t border-gray-100 px-4 py-3 flex flex-col gap-2">
                {erroGrupo && <p className="text-xs text-[#F0997B]">{erroGrupo}</p>}
                <button
                  onClick={handleCriarGrupo}
                  disabled={criandoGrupo}
                  className="btn-primary w-full py-2.5 text-sm disabled:opacity-40"
                >
                  {criandoGrupo
                    ? <span className="ti ti-loader-2 animate-spin text-sm" />
                    : 'Criar grupo'}
                </button>
              </div>
            </div>
          )}

          {/* ══ MODO TRANSMISSÃO ═══════════════════════════════════════════════ */}
          {!carregando && modo === 'transmissao' && isAdmin && (
            <div className="flex flex-col gap-0">

              {/* Seletor de alvo */}
              <div className="px-4 py-3 border-b border-gray-50">
                <p className="text-[10px] font-medium text-gray-400 uppercase tracking-wider mb-2">
                  Enviar para
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: 'turma',    label: 'Turma',     icone: 'ti-school' },
                      { key: 'segmento', label: 'Segmento',  icone: 'ti-category' },
                      { key: 'serie',    label: 'Série/Ano', icone: 'ti-calendar' },
                      { key: 'setor',    label: 'Setor',     icone: 'ti-building' },
                      { key: 'membros',  label: 'Membros',   icone: 'ti-users' },
                    ] as { key: AlvoTx; label: string; icone: string }[]
                  ).map(opt => (
                    <button
                      key={opt.key}
                      onClick={() => setAlvoTx(opt.key)}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border transition-colors
                        ${alvoTx === opt.key
                          ? 'bg-elos-50 border-elos-400 text-elos-600'
                          : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}
                    >
                      <span className={`${opt.icone} text-xs`} />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* ── Alvo: Turma ── */}
              {alvoTx === 'turma' && (
                <div className="px-4 py-3 border-b border-gray-50">
                  <label className="label mb-1.5">Turma</label>
                  <select
                    value={turmaTxId}
                    onChange={e => setTurmaTxId(e.target.value)}
                    className="input w-full text-xs"
                  >
                    <option value="">Selecione uma turma…</option>
                    {segmentos.map(seg => (
                      <optgroup key={seg} label={seg}>
                        {turmas.filter(t => t.segmento === seg).map(t => (
                          <option key={t.id} value={t.id}>{t.serie} {t.nome}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              )}

              {/* ── Alvo: Segmento ── */}
              {alvoTx === 'segmento' && (
                <div className="px-4 py-3 border-b border-gray-50">
                  <label className="label mb-1.5">Segmento</label>
                  <select
                    value={segmentoTx}
                    onChange={e => setSegmentoTx(e.target.value)}
                    className="input w-full text-xs"
                  >
                    <option value="">Selecione um segmento…</option>
                    {segmentos.map(seg => (
                      <option key={seg} value={seg}>{seg}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* ── Alvo: Série/Ano ── */}
              {alvoTx === 'serie' && (
                <div className="px-4 py-3 border-b border-gray-50 flex flex-col gap-2">
                  <div>
                    <label className="label mb-1.5">Série</label>
                    <select
                      value={serieTx}
                      onChange={e => setSerieTx(e.target.value)}
                      className="input w-full text-xs"
                    >
                      <option value="">Selecione uma série…</option>
                      {series.map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  {anosLetivos.length > 0 && (
                    <div>
                      <label className="label mb-1.5">Ano letivo (opcional)</label>
                      <select
                        value={anoLetivoTxId}
                        onChange={e => setAnoLetivoTxId(e.target.value)}
                        className="input w-full text-xs"
                      >
                        <option value="">Todos os anos</option>
                        {anosLetivos.map(a => (
                          <option key={a.id} value={a.id}>{a.ano}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* ── Alvo: Setor ── */}
              {alvoTx === 'setor' && (
                <div className="px-4 py-3 border-b border-gray-50">
                  <label className="label mb-1.5">Setor</label>
                  <select
                    value={setorTxSlug}
                    onChange={e => setSetorTxSlug(e.target.value)}
                    className="input w-full text-xs"
                  >
                    <option value="">Selecione um setor…</option>
                    {setores.map(s => (
                      <option key={s.slug} value={s.slug}>{s.nome}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* ── Alvo: Membros específicos ── */}
              {alvoTx === 'membros' && (
                <>
                  <div className="px-4 py-3 border-b border-gray-50">
                    <input
                      type="text"
                      placeholder="Nome da transmissão…"
                      value={nomeTx}
                      onChange={e => setNomeTx(e.target.value)}
                      className="input w-full"
                    />
                  </div>

                  {/* Filtros de tipo */}
                  {barraFiltros}

                  <div className="px-4 py-2 border-b border-gray-50">
                    <div className="relative">
                      <span className="ti ti-search absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-300 text-sm pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Buscar destinatário…"
                        value={buscaTx}
                        onChange={e => setBuscaTx(e.target.value)}
                        className="input text-xs py-1.5 pl-7 w-full"
                      />
                    </div>
                  </div>
                  {membrosTx.length > 0 && (
                    <div className="flex items-center gap-2 px-4 py-2 bg-elos-50 border-b border-elos-100">
                      <span className="ti ti-speakerphone text-elos-400 text-sm" />
                      <span className="text-xs text-elos-600">
                        {membrosTx.length} destinatário{membrosTx.length > 1 ? 's' : ''}
                      </span>
                    </div>
                  )}
                  {(() => {
                    const filtrados = contatosVisiveis.filter(c =>
                      !buscaTx || c.nome.toLowerCase().includes(buscaTx.toLowerCase())
                    )
                    const grupos = buscaTx
                      ? [{ label: 'Resultados', itens: filtrados }]
                      : gruposPorPerfil(filtrados).map(g => ({ label: g.label, itens: g.itens }))
                    return grupos.map(g => (
                      <section key={g.label}>
                        <p className="px-4 pt-3 pb-1 text-[10px] font-medium text-gray-400 uppercase tracking-wider">
                          {g.label}
                        </p>
                        {g.itens.map(c => (
                          <MembroCheck
                            key={c.id}
                            c={c}
                            selecionado={membrosTx.includes(c.id)}
                            onToggle={() => toggleTx(c.id)}
                          />
                        ))}
                      </section>
                    ))
                  })()}
                  <div className="h-2" />
                </>
              )}

              {/* Rodapé com botão */}
              <div className="sticky bottom-0 bg-white border-t border-gray-100 px-4 py-3 flex flex-col gap-2">
                {erroTx && <p className="text-xs text-[#F0997B]">{erroTx}</p>}
                <button
                  onClick={handleCriarTransmissao}
                  disabled={criandoTx}
                  className="btn-primary w-full py-2.5 text-sm disabled:opacity-40"
                >
                  {criandoTx
                    ? <span className="ti ti-loader-2 animate-spin text-sm" />
                    : 'Criar lista de transmissão'}
                </button>
              </div>
            </div>
          )}
          {/* ══ MODO ALUNOS E RESPONSÁVEIS ════════════════════════════════════ */}
          {!carregando && modo === 'alunos' && isStaff && (() => {
            const todosItens = [...alunos, ...responsaveis]
            const todasSeries  = Array.from(new Set(todosItens.map(i => i.turma_serie))).sort()
            const turmasDaSerie = Array.from(new Set(
              todosItens
                .filter(i => !filtroSerie || i.turma_serie === filtroSerie)
                .map(i => i.turma_nome)
            )).sort()

            const filtrado = todosItens.filter(item => {
              if (filtroSerie && item.turma_serie !== filtroSerie) return false
              if (filtroTurma && item.turma_nome !== filtroTurma) return false
              const q = buscaAlunos.toLowerCase()
              if (q) {
                const nomeMatch = item.nome.toLowerCase().includes(q)
                const alunoMatch = item.tipo === 'responsavel' && item.aluno_nome.toLowerCase().includes(q)
                if (!nomeMatch && !alunoMatch) return false
              }
              return true
            })

            const alunosFiltrados = filtrado.filter(i => i.tipo === 'aluno') as AlunoChat[]
            const respFiltrados   = filtrado.filter(i => i.tipo === 'responsavel') as ResponsavelChat[]

            return (
              <div className="flex flex-col">
                {/* Filtros */}
                <div className="px-4 py-2.5 border-b border-gray-50 flex flex-col gap-2">
                  <div className="relative">
                    <span className="ti ti-search absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-300 text-sm pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Buscar por nome…"
                      value={buscaAlunos}
                      onChange={e => setBuscaAlunos(e.target.value)}
                      className="input text-xs py-1.5 pl-7 w-full"
                      autoFocus
                    />
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={filtroSerie}
                      onChange={e => { setFiltroSerie(e.target.value); setFiltroTurma('') }}
                      className="input text-xs flex-1"
                    >
                      <option value="">Série / Ano</option>
                      {todasSeries.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <select
                      value={filtroTurma}
                      onChange={e => setFiltroTurma(e.target.value)}
                      className="input text-xs flex-1"
                    >
                      <option value="">Turma</option>
                      {turmasDaSerie.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                </div>

                {carregandoAlunos && (
                  <div className="flex items-center justify-center py-10 text-gray-300">
                    <span className="ti ti-loader-2 animate-spin text-2xl" />
                  </div>
                )}

                {!carregandoAlunos && !filtrado.length && (
                  <p className="p-6 text-center text-xs text-gray-400">Nenhum resultado encontrado.</p>
                )}

                {/* Alunos */}
                {!carregandoAlunos && alunosFiltrados.length > 0 && (
                  <section>
                    <p className="px-4 pt-3 pb-1 text-[10px] font-medium text-gray-400 uppercase tracking-wider">
                      Alunos
                    </p>
                    {alunosFiltrados.map(a => (
                      <button
                        key={`aluno-${a.id}`}
                        onClick={() => abrirIndividualAlunoResp(a.id, 'aluno')}
                        disabled={abrindo === a.id}
                        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors disabled:opacity-50"
                      >
                        <div className="w-9 h-9 rounded-full bg-elos-50 flex items-center justify-center text-xs text-elos-600 font-medium shrink-0 overflow-hidden">
                          {a.avatar_url
                            ? <img src={a.avatar_url} className="w-full h-full object-cover" alt="" />
                            : iniciaisNome(a.nome)
                          }
                        </div>
                        <div className="flex-1 text-left min-w-0">
                          <p className="text-xs text-gray-700 truncate">{a.nome}</p>
                          <p className="text-[11px] text-gray-400 truncate">{a.turma_nome} · {a.turma_serie}</p>
                        </div>
                        {abrindo === a.id
                          ? <span className="ti ti-loader-2 animate-spin text-elos-400 text-sm" />
                          : <span className="ti ti-chevron-right text-gray-300 text-sm" />
                        }
                      </button>
                    ))}
                  </section>
                )}

                {/* Responsáveis */}
                {!carregandoAlunos && respFiltrados.length > 0 && (
                  <section>
                    <p className="px-4 pt-3 pb-1 text-[10px] font-medium text-gray-400 uppercase tracking-wider">
                      Responsáveis
                    </p>
                    {respFiltrados.map((r, idx) => (
                      <button
                        key={`resp-${r.id}-${r.aluno_id}-${idx}`}
                        onClick={() => abrirIndividualAlunoResp(r.id, 'responsavel')}
                        disabled={abrindo === r.id}
                        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors disabled:opacity-50"
                      >
                        <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center text-xs text-gray-500 font-medium shrink-0 overflow-hidden">
                          {r.avatar_url
                            ? <img src={r.avatar_url} className="w-full h-full object-cover" alt="" />
                            : iniciaisNome(r.nome)
                          }
                        </div>
                        <div className="flex-1 text-left min-w-0">
                          <p className="text-xs text-gray-700 truncate">
                            {r.nome}
                            <span className="text-gray-400 font-normal"> (Responsável)</span>
                          </p>
                          <p className="text-[11px] text-gray-400 truncate">
                            {r.aluno_nome} · {r.turma_nome} · {r.turma_serie}
                          </p>
                        </div>
                        {abrindo === r.id
                          ? <span className="ti ti-loader-2 animate-spin text-elos-400 text-sm" />
                          : <span className="ti ti-chevron-right text-gray-300 text-sm" />
                        }
                      </button>
                    ))}
                  </section>
                )}

                <div className="h-4" />
              </div>
            )
          })()}
        </div>
      </div>
    </div>
  )
}
