'use client'

import { useState, useTransition } from 'react'
import { iniciaisNome } from '@/lib/utils'
import { maskCpf, maskTelefone, maskCep } from '@/lib/masks'
import {
  atualizarAluno,
  criarResponsavel,
  atualizarResponsavel,
  removerResponsavel,
  setPaisSeparados,
  criarAlergia,
  atualizarAlergia,
  removerAlergia,
  criarMedicamento,
  atualizarMedicamento,
  removerMedicamento,
  removerAnexoMedicamento,
} from '@/modules/alunos/actions'
import {
  salvarMatriculaAluno,
  excluirMatriculaAluno,
  rescindirMatricula,
} from '@/modules/financeiro/actions'

// ── Types ──────────────────────────────────────────────────────────────────────

type Endereco = {
  rua?: string | null
  numero?: string | null
  bairro?: string | null
  cidade?: string | null
  estado?: string | null
  cep?: string | null
}

export type AlunoDetail = {
  id: string
  matricula: string
  nome: string
  cpf?: string | null
  data_nascimento?: string | null
  telefone?: string | null
  email?: string | null
  observacoes?: string | null
  foto_url?: string | null
  pais_separados: boolean
  endereco?: Endereco | null
}

export type AlergiaDetail = {
  id: string
  nome: string
  gravidade?: string | null
  observacoes?: string | null
}

export type MedicamentoAnexo = {
  path: string
  nome: string
  tipo: string
  url: string | null
}

export type MedicamentoDetail = {
  id: string
  nome: string
  posologia?: string | null
  horarios: string[]
  uso_continuo: boolean
  vigencia_inicio?: string | null
  vigencia_fim?: string | null
  observacoes?: string | null
  anexos: MedicamentoAnexo[]
}

export type ResponsavelDetail = {
  id: string
  nome: string
  cpf?: string | null
  telefone?: string | null
  email?: string | null
  grau_parentesco: string
  responsavel_financeiro: boolean
  falecido: boolean
  perfil_id?: string | null
}

export type MatriculaDetail = {
  id: string
  ano_letivo_id: string
  turma_id?: string | null
  segmento?: string | null
  serie?: string | null
  turno?: string | null
  horario?: string | null
  inicio_vigencia?: string | null
  fim_vigencia?: string | null
  qtd_parcelas: number
  dia_vencimento: number
  valor_cheio: number
  desconto_pedagogico?: number | null
  valor_liquido: number
  valor_contaturno?: number | null
  desconto_contaturno?: number | null
  status?: string | null
  data_rescisao?: string | null
  observacao?: string | null
  ano_letivo?: { ano: number } | null
  turma?: { nome: string; serie: string } | null
}

export type AnoLetivoBasico = {
  id: string
  ano: number
}

export type SerieSegmento = { segmento: string; serie: string; ordem: number }

type SheetState =
  | null
  | { tipo: 'novo-responsavel' }
  | { tipo: 'editar-responsavel'; responsavel: ResponsavelDetail }
  | { tipo: 'nova-matricula'; defaults?: MatriculaDetail }
  | { tipo: 'editar-matricula'; matricula: MatriculaDetail }
  | { tipo: 'nova-alergia' }
  | { tipo: 'editar-alergia'; alergia: AlergiaDetail }
  | { tipo: 'novo-medicamento' }
  | { tipo: 'editar-medicamento'; medicamento: MedicamentoDetail }

// ── Constants ──────────────────────────────────────────────────────────────────

// Filiação: pode haver 2 pais / 2 mães; "Outro" cobre demais casos
const GRAUS = ['Pai', 'Mãe', 'Avó', 'Avô', 'Tio', 'Tia', 'Outro']

const ESTADOS = [
  'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA',
  'MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN',
  'RS','RO','RR','SC','SP','SE','TO',
]

const GRAVIDADES = ['Leve', 'Moderada', 'Grave']

const TURNOS = [
  { value: 'manha',    label: 'Manhã'    },
  { value: 'tarde',    label: 'Tarde'    },
  { value: 'integral', label: 'Integral' },
  { value: 'noturno',  label: 'Noturno'  },
]

// ── Helpers ────────────────────────────────────────────────────────────────────

function fmt(n: number | null | undefined) {
  return (n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// ── Accordion ──────────────────────────────────────────────────────────────────

function Accordion({
  icon, title, subtitle, open, onToggle, children,
}: {
  icon: string
  title: string
  subtitle: string
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <div className="card overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center gap-3 px-5 py-4 hover:bg-gray-50 transition-colors text-left"
      >
        <div className="w-8 h-8 rounded-xl bg-elos-50 flex items-center justify-center flex-shrink-0">
          <i className={`ti ${icon} text-sm text-elos-400`} aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-800">{title}</p>
          <p className="text-xs text-gray-400 truncate mt-0.5">{subtitle}</p>
        </div>
        <i
          className={`ti ${open ? 'ti-chevron-up' : 'ti-chevron-down'} text-gray-400 flex-shrink-0`}
          aria-hidden="true"
        />
      </button>
      {open && <div className="border-t border-gray-50">{children}</div>}
    </div>
  )
}

// ── Sheet ──────────────────────────────────────────────────────────────────────

function Sheet({
  icon = 'ti-user',
  title,
  subtitle,
  onClose,
  children,
}: {
  icon?: string
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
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
                <i className={`ti ${icon} text-base text-elos-400`} aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-800">{title}</p>
                {subtitle && <p className="text-xs text-gray-400">{subtitle}</p>}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
            >
              <i className="ti ti-x text-base" aria-hidden="true" />
            </button>
          </div>
          {children}
        </div>
      </div>
    </>
  )
}

// ── Dados Gerais Form ──────────────────────────────────────────────────────────

function DadosGeraisForm({
  aluno,
  onCancel,
  onSave,
  isPending,
  erro,
}: {
  aluno: AlunoDetail
  onCancel: () => void
  onSave: (fd: FormData) => void
  isPending: boolean
  erro?: string
}) {
  const end = aluno.endereco ?? {}

  return (
    <form
      onSubmit={e => { e.preventDefault(); onSave(new FormData(e.currentTarget)) }}
      className="p-5 space-y-5"
    >
      {erro && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-600">
          {erro}
        </div>
      )}
      {/* Foto */}
      <div className="flex items-center gap-4">
        {aluno.foto_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={aluno.foto_url} alt="" className="w-16 h-16 rounded-full object-cover" />
        ) : (
          <div className="w-16 h-16 rounded-full bg-elos-50 flex items-center justify-center text-lg font-medium text-elos-600">
            {iniciaisNome(aluno.nome)}
          </div>
        )}
        <div className="flex-1">
          <label className="label">Foto do aluno</label>
          <input name="foto" type="file" accept="image/jpeg,image/png,image/webp" className="input pt-1.5 text-sm text-gray-500" />
        </div>
      </div>

      {/* Identificação */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Matrícula *</label>
          <input
            name="matricula" type="text" className="input"
            defaultValue={aluno.matricula} required
          />
        </div>
        <div>
          <label className="label">Nome completo *</label>
          <input
            name="nome" type="text" className="input"
            placeholder="Nome do aluno" defaultValue={aluno.nome} required
          />
        </div>
        <div>
          <label className="label">CPF</label>
          <input
            name="cpf" type="text" className="input"
            placeholder="000.000.000-00" defaultValue={aluno.cpf ?? ''}
            onChange={e => { e.target.value = maskCpf(e.target.value) }}
          />
        </div>
        <div>
          <label className="label">Data de nascimento</label>
          <input
            name="data_nascimento" type="date" className="input"
            defaultValue={aluno.data_nascimento ?? ''}
          />
        </div>
        <div>
          <label className="label">Telefone</label>
          <input
            name="telefone" type="tel" className="input"
            placeholder="(11) 99999-9999" defaultValue={aluno.telefone ?? ''}
            onChange={e => { e.target.value = maskTelefone(e.target.value) }}
          />
        </div>
        <div>
          <label className="label">E-mail</label>
          <input
            name="email" type="email" className="input"
            placeholder="aluno@email.com" defaultValue={aluno.email ?? ''}
          />
        </div>
        <div className="col-span-2">
          <label className="label">Observações gerais</label>
          <textarea
            name="observacoes"
            rows={3}
            className="input resize-none"
            placeholder="Informações relevantes sobre o aluno…"
            defaultValue={aluno.observacoes ?? ''}
          />
        </div>
      </div>

      {/* Mantém o indicador de pais separados (editado na seção Filiação) */}
      {aluno.pais_separados && <input type="hidden" name="pais_separados" value="on" />}

      {/* Endereço */}
      <div>
        <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">Endereço</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="label">Rua</label>
            <input
              name="rua" type="text" className="input"
              placeholder="Rua das Flores" defaultValue={end.rua ?? ''}
            />
          </div>
          <div>
            <label className="label">Número</label>
            <input
              name="numero" type="text" className="input"
              placeholder="123" defaultValue={end.numero ?? ''}
            />
          </div>
          <div>
            <label className="label">Bairro</label>
            <input
              name="bairro" type="text" className="input"
              placeholder="Centro" defaultValue={end.bairro ?? ''}
            />
          </div>
          <div>
            <label className="label">Cidade</label>
            <input
              name="cidade" type="text" className="input"
              placeholder="São Paulo" defaultValue={end.cidade ?? ''}
            />
          </div>
          <div>
            <label className="label">Estado</label>
            <select name="estado" className="input" defaultValue={end.estado ?? ''}>
              <option value="">—</option>
              {ESTADOS.map(uf => <option key={uf} value={uf}>{uf}</option>)}
            </select>
          </div>
          <div>
            <label className="label">CEP</label>
            <input
              name="cep" type="text" className="input"
              placeholder="00000-000" defaultValue={end.cep ?? ''}
              onChange={e => { e.target.value = maskCep(e.target.value) }}
            />
          </div>
        </div>
      </div>

      {/* Ações */}
      <div className="flex gap-3 pt-1">
        <button type="button" onClick={onCancel} className="btn-secondary flex-1">
          Cancelar
        </button>
        <button type="submit" disabled={isPending} className="btn-primary flex-1">
          {isPending ? 'Salvando…' : 'Salvar'}
        </button>
      </div>
    </form>
  )
}

// ── Responsável (Filiação) Row ─────────────────────────────────────────────────

function ResponsavelRow({
  resp,
  onEditar,
  onExcluir,
}: {
  resp: ResponsavelDetail
  onEditar: () => void
  onExcluir: () => void
}) {
  return (
    <div className="flex items-start gap-3 px-5 py-3 hover:bg-gray-50 group border-b border-gray-50 last:border-0">
      <div className="w-8 h-8 rounded-full bg-elos-50 flex items-center justify-center text-xs text-elos-600 flex-shrink-0 mt-0.5">
        {iniciaisNome(resp.nome)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className={`text-sm ${resp.falecido ? 'text-gray-500' : 'text-gray-800'}`}>{resp.nome}</p>
          <span className="badge badge-gray">{resp.grau_parentesco}</span>
          {resp.responsavel_financeiro && <span className="badge badge-blue">Financeiro</span>}
          {resp.falecido && <span className="badge badge-gray">Falecido(a)</span>}
          {resp.perfil_id && (
            <span className="badge badge-green">
              <i className="ti ti-check text-xs" aria-hidden="true" /> Habilitado
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-3 mt-0.5 text-xs text-gray-400">
          {resp.telefone && <span>{resp.telefone}</span>}
          {resp.email && <span>{resp.email}</span>}
          {resp.cpf && <span>{resp.cpf}</span>}
        </div>
      </div>
      <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 pt-0.5">
        <button
          type="button" title="Editar" onClick={onEditar}
          className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors"
        >
          <i className="ti ti-pencil text-sm" aria-hidden="true" />
        </button>
        <button
          type="button" title="Excluir" onClick={onExcluir}
          className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors"
        >
          <i className="ti ti-trash text-sm" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

// ── Responsável (Filiação) Form ────────────────────────────────────────────────

function ResponsavelForm({
  defaults,
  onSubmit,
  isPending,
  erro,
}: {
  defaults?: Partial<ResponsavelDetail>
  onSubmit: (fd: FormData) => void
  isPending: boolean
  erro?: string
}) {
  return (
    <form
      onSubmit={e => { e.preventDefault(); onSubmit(new FormData(e.currentTarget)) }}
      className="space-y-4"
    >
      {erro && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-600">
          {erro}
        </div>
      )}
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className="label">Nome completo *</label>
          <input
            name="nome" type="text" className="input"
            placeholder="Nome do responsável"
            defaultValue={defaults?.nome ?? ''} required
          />
        </div>
        <div>
          <label className="label">CPF</label>
          <input
            name="cpf" type="text" className="input"
            placeholder="000.000.000-00"
            defaultValue={defaults?.cpf ?? ''}
            onChange={e => { e.target.value = maskCpf(e.target.value) }}
          />
        </div>
        <div>
          <label className="label">Telefone</label>
          <input
            name="telefone" type="tel" className="input"
            placeholder="(11) 99999-9999"
            defaultValue={defaults?.telefone ?? ''}
            onChange={e => { e.target.value = maskTelefone(e.target.value) }}
          />
        </div>
        <div className="col-span-2">
          <label className="label">E-mail</label>
          <input
            name="email" type="email" className="input"
            placeholder="responsavel@email.com"
            defaultValue={defaults?.email ?? ''}
          />
        </div>
        <div>
          <label className="label">Parentesco *</label>
          <select
            name="grau_parentesco" className="input"
            defaultValue={defaults?.grau_parentesco ?? 'Mãe'} required
          >
            {GRAUS.map(g => <option key={g} value={g}>{g}</option>)}
            {defaults?.grau_parentesco && !GRAUS.includes(defaults.grau_parentesco) && (
              <option value={defaults.grau_parentesco}>{defaults.grau_parentesco}</option>
            )}
          </select>
        </div>
        <div className="flex flex-col justify-end gap-2 pb-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              name="responsavel_financeiro"
              defaultChecked={defaults?.responsavel_financeiro ?? false}
              className="w-4 h-4 rounded accent-elos-400"
            />
            <span className="text-sm text-gray-700">Responsável financeiro</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              name="falecido"
              defaultChecked={defaults?.falecido ?? false}
              className="w-4 h-4 rounded accent-elos-400"
            />
            <span className="text-sm text-gray-700">Falecido(a)</span>
          </label>
        </div>
      </div>
      <button type="submit" disabled={isPending} className="btn-primary w-full">
        {isPending ? 'Salvando…' : 'Salvar'}
      </button>
    </form>
  )
}

// ── Matrícula Row ──────────────────────────────────────────────────────────────

const MAT_STATUS: Record<string, { label: string; cls: string }> = {
  pendente:   { label: 'Pendente',   cls: 'badge-amber' },
  confirmado: { label: 'Confirmado', cls: 'badge-green' },
  rescindido: { label: 'Rescindido', cls: 'badge-coral' },
}

function MatriculaRow({
  mat,
  alunoId,
  ehMaisRecente,
  onEditar,
  onExcluir,
  onRematricular,
}: {
  mat: MatriculaDetail
  alunoId: string
  ehMaisRecente: boolean
  onEditar: () => void
  onExcluir: () => void
  onRematricular: () => void
}) {
  const anoLabel      = mat.ano_letivo?.ano ?? '—'
  const turmaLabel    = mat.turma ? `${mat.turma.serie} ${mat.turma.nome}`.trim() : null
  const turnoLabel    = TURNOS.find(t => t.value === mat.turno)?.label ?? mat.turno

  const valorPedReal  = (mat.valor_cheio        ?? 0) * (1 - (mat.desconto_pedagogico  ?? 0) / 100)
  const valorContReal = (mat.valor_contaturno   ?? 0) * (1 - (mat.desconto_contaturno  ?? 0) / 100)
  const valorTotal    = valorPedReal + valorContReal

  const st = MAT_STATUS[mat.status ?? 'pendente'] ?? MAT_STATUS.pendente
  const rescindida = mat.status === 'rescindido'

  return (
    <div className={`flex items-start gap-3 px-5 py-3 hover:bg-gray-50 group border-b border-gray-50 last:border-0 ${rescindida ? 'opacity-70' : ''}`}>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-medium text-gray-800">Ano {anoLabel}</p>
          {mat.serie && <span className="text-sm text-gray-500">{mat.serie}</span>}
          <span className={`badge ${st.cls}`}>{st.label}</span>
        </div>
        <div className="flex flex-wrap gap-3 mt-0.5 text-xs text-gray-400">
          {mat.segmento && <span>{mat.segmento}</span>}
          {turnoLabel && <span>{turnoLabel}</span>}
          {mat.horario && <span>{mat.horario}</span>}
          {turmaLabel && <span>Turma: {turmaLabel}</span>}
          {valorTotal > 0 && (
            <span className="font-medium text-gray-600">
              R$ {fmt(valorTotal)}/mês · {mat.qtd_parcelas || 12}x
            </span>
          )}
        </div>
      </div>
      <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 pt-0.5">
        <a
          href={`/dashboard/alunos/${alunoId}/contrato/${mat.id}`}
          target="_blank"
          rel="noopener noreferrer"
          title="Imprimir contrato"
          className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors"
        >
          <i className="ti ti-printer text-sm" aria-hidden="true" />
        </a>
        {ehMaisRecente && !rescindida && (
          <button
            type="button" title="Rematricular (copia os dados para o próximo ano)" onClick={onRematricular}
            className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors"
          >
            <i className="ti ti-refresh text-sm" aria-hidden="true" />
          </button>
        )}
        <button
          type="button" title="Editar" onClick={onEditar}
          className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors"
        >
          <i className="ti ti-pencil text-sm" aria-hidden="true" />
        </button>
        <button
          type="button" title="Excluir" onClick={onExcluir}
          className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors"
        >
          <i className="ti ti-trash text-sm" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

// ── Matrícula Form ─────────────────────────────────────────────────────────────

function MatriculaForm({
  defaults,
  anosLetivos,
  series,
  segmentos,
  onSubmit,
  onRescindir,
  isPending,
  podeRescindir,
}: {
  defaults?: Partial<MatriculaDetail>
  anosLetivos: AnoLetivoBasico[]
  series: SerieSegmento[]
  segmentos: string[]
  onSubmit: (fd: FormData) => void
  onRescindir?: () => void
  isPending: boolean
  podeRescindir?: boolean
}) {
  const [valorPed,     setValorPed]     = useState(defaults?.valor_cheio        ?? 0)
  const [descontoPed,  setDescontoPed]  = useState(defaults?.desconto_pedagogico ?? 0)
  const [valorCont,    setValorCont]    = useState(defaults?.valor_contaturno    ?? 0)
  const [descontoCont, setDescontoCont] = useState(defaults?.desconto_contaturno ?? 0)
  const [qtdParcelas,  setQtdParcelas]  = useState(defaults?.qtd_parcelas        ?? 12)
  const [segmento,     setSegmento]     = useState(defaults?.segmento ?? '')

  const valorPedReal  = valorPed  * (1 - descontoPed  / 100)
  const valorContReal = valorCont * (1 - descontoCont / 100)
  const valorTotal    = valorPedReal + valorContReal
  const valorAnual    = valorTotal * 12
  const valorParcela  = qtdParcelas > 0 ? valorAnual / qtdParcelas : 0

  const seriesDoSegmento = series
    .filter(s => s.segmento === segmento)
    .sort((a, b) => a.ordem - b.ordem)

  const turmaLabel = defaults?.turma
    ? `${defaults.turma.serie} ${defaults.turma.nome}`.trim()
    : null

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    fd.set('valor_liquido', valorPedReal.toFixed(2))
    onSubmit(fd)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">

      {/* Identificação */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Ano letivo *</label>
          <select
            name="ano_letivo_id" className="input"
            defaultValue={defaults?.ano_letivo_id ?? ''} required
          >
            <option value="">Selecione…</option>
            {anosLetivos.map(a => (
              <option key={a.id} value={a.id}>{a.ano}</option>
            ))}
          </select>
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
            {defaults?.serie && !seriesDoSegmento.some(s => s.serie === defaults.serie) && segmento && (
              <option value={defaults.serie}>{defaults.serie}</option>
            )}
          </select>
        </div>
        <div>
          <label className="label">Turno</label>
          <select name="turno" className="input" defaultValue={defaults?.turno ?? ''}>
            <option value="">—</option>
            {TURNOS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Horário</label>
          <input
            name="horario" type="text" className="input"
            placeholder="7h às 12h"
            defaultValue={defaults?.horario ?? ''}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Início vigência</label>
            <input name="inicio_vigencia" type="date" className="input" defaultValue={defaults?.inicio_vigencia ?? ''} />
          </div>
          <div>
            <label className="label">Fim vigência</label>
            <input name="fim_vigencia" type="date" className="input" defaultValue={defaults?.fim_vigencia ?? ''} />
          </div>
        </div>
      </div>

      {/* Mensalidade pedagógica */}
      <div className="bg-elos-50 rounded-xl p-4 space-y-3">
        <p className="text-xs font-medium text-elos-600 uppercase tracking-wide">
          Mensalidade pedagógica
        </p>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="label">Valor (R$)</label>
            <input
              name="valor_cheio" type="number" step="0.01" min="0"
              className="input bg-white"
              value={valorPed}
              onChange={e => setValorPed(parseFloat(e.target.value) || 0)}
            />
          </div>
          <div>
            <label className="label">% Desconto</label>
            <input
              name="desconto_pedagogico" type="number" step="0.1" min="0" max="100"
              className="input bg-white"
              value={descontoPed}
              onChange={e => setDescontoPed(parseFloat(e.target.value) || 0)}
            />
          </div>
          <div>
            <label className="label">Valor real (R$)</label>
            <p className="input bg-elos-100/30 text-elos-600 font-medium cursor-default select-none">
              {fmt(valorPedReal)}
            </p>
          </div>
        </div>
      </div>

      {/* Contaturno */}
      <div className="bg-gray-50 rounded-xl p-4 space-y-3">
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Contaturno</p>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="label">Valor (R$)</label>
            <input
              name="valor_contaturno" type="number" step="0.01" min="0"
              className="input"
              value={valorCont}
              onChange={e => setValorCont(parseFloat(e.target.value) || 0)}
            />
          </div>
          <div>
            <label className="label">% Desconto</label>
            <input
              name="desconto_contaturno" type="number" step="0.1" min="0" max="100"
              className="input"
              value={descontoCont}
              onChange={e => setDescontoCont(parseFloat(e.target.value) || 0)}
            />
          </div>
          <div>
            <label className="label">Valor real (R$)</label>
            <p className="input bg-gray-100 text-gray-600 cursor-default select-none">
              {fmt(valorContReal)}
            </p>
          </div>
        </div>
      </div>

      {/* Parcelamento — o valor da parcela é calculado automaticamente
          (valor anual = mensal × 12 ÷ parcelas). Ao salvar, as mensalidades
          são geradas com vencimento no dia informado. */}
      <div className="bg-elos-50 rounded-xl p-4 space-y-3">
        <p className="text-xs font-medium text-elos-600 uppercase tracking-wide">Parcelamento</p>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="label">Qtd. parcelas</label>
            <input
              name="qtd_parcelas" type="number" min="1" max="12"
              className="input bg-white"
              value={qtdParcelas}
              onChange={e => setQtdParcelas(parseInt(e.target.value) || 0)}
            />
          </div>
          <div>
            <label className="label">Dia do pagamento</label>
            <input
              name="dia_vencimento" type="number" min="1" max="28"
              className="input bg-white"
              defaultValue={defaults?.dia_vencimento ?? 10}
            />
          </div>
          <div>
            <label className="label">Valor da parcela (R$)</label>
            <p className="input bg-elos-100/30 text-elos-600 font-medium cursor-default select-none">
              {fmt(valorParcela)}
            </p>
          </div>
        </div>
        <p className="text-xs text-gray-400">
          Valor anual (mensal × 12): <span className="text-gray-600">R$ {fmt(valorAnual)}</span> — ao salvar, as mensalidades do ano são geradas automaticamente.
        </p>
      </div>

      {/* Total */}
      <div className="flex items-center justify-end gap-3 px-1 py-2 border-t border-gray-100">
        <span className="text-sm text-gray-500">Valor total mensal</span>
        <span className="text-base font-medium text-elos-600">R$ {fmt(valorTotal)}</span>
      </div>

      {/* Status + Turma */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Status</label>
          <select name="status" className="input" defaultValue={defaults?.status && defaults.status !== 'rescindido' ? defaults.status : 'pendente'}>
            <option value="pendente">Pendente</option>
            <option value="confirmado">Confirmado</option>
          </select>
        </div>
        <div>
          <label className="label">Turma</label>
          <p className="input bg-gray-50 text-gray-400 text-xs cursor-default truncate select-none">
            {turmaLabel ?? 'Preenchida ao montar a turma'}
          </p>
        </div>
      </div>

      {/* Observações */}
      <div>
        <label className="label">Observações</label>
        <textarea
          name="observacao"
          rows={3}
          className="input resize-none"
          placeholder="Condições especiais, acordos, informações relevantes…"
          defaultValue={defaults?.observacao ?? ''}
        />
      </div>

      <button type="submit" disabled={isPending} className="btn-primary w-full">
        {isPending ? 'Salvando…' : 'Salvar matrícula'}
      </button>

      {podeRescindir && onRescindir && (
        <button
          type="button"
          disabled={isPending}
          onClick={onRescindir}
          className="btn-ghost w-full text-red-500 hover:text-red-600"
        >
          <i className="ti ti-file-off text-sm mr-1" aria-hidden="true" />
          Rescindir contrato de matrícula
        </button>
      )}
    </form>
  )
}

// ── Alergia Row ────────────────────────────────────────────────────────────────

const GRAVIDADE_BADGE: Record<string, string> = {
  Leve:     'badge-blue',
  Moderada: 'badge-amber',
  Grave:    'badge-coral',
}

function AlergiaRow({
  alergia,
  onEditar,
  onExcluir,
}: {
  alergia: AlergiaDetail
  onEditar: () => void
  onExcluir: () => void
}) {
  return (
    <div className="flex items-start gap-3 px-5 py-3 hover:bg-gray-50 group border-b border-gray-50 last:border-0">
      <div className="w-8 h-8 rounded-full bg-elos-50 flex items-center justify-center flex-shrink-0 mt-0.5">
        <i className="ti ti-alert-triangle text-sm text-elos-400" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm text-gray-800">{alergia.nome}</p>
          {alergia.gravidade && (
            <span className={`badge ${GRAVIDADE_BADGE[alergia.gravidade] ?? 'badge-gray'}`}>
              {alergia.gravidade}
            </span>
          )}
        </div>
        {alergia.observacoes && (
          <p className="text-xs text-gray-400 mt-0.5">{alergia.observacoes}</p>
        )}
      </div>
      <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 pt-0.5">
        <button
          type="button" title="Editar" onClick={onEditar}
          className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors"
        >
          <i className="ti ti-pencil text-sm" aria-hidden="true" />
        </button>
        <button
          type="button" title="Excluir" onClick={onExcluir}
          className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors"
        >
          <i className="ti ti-trash text-sm" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

// ── Alergia Form ───────────────────────────────────────────────────────────────

function AlergiaForm({
  defaults,
  onSubmit,
  isPending,
}: {
  defaults?: Partial<AlergiaDetail>
  onSubmit: (fd: FormData) => void
  isPending: boolean
}) {
  return (
    <form
      onSubmit={e => { e.preventDefault(); onSubmit(new FormData(e.currentTarget)) }}
      className="space-y-4"
    >
      <div>
        <label className="label">Alergia *</label>
        <input
          name="nome" type="text" className="input"
          placeholder="Ex: amendoim, lactose, glúten…"
          defaultValue={defaults?.nome ?? ''} required
        />
      </div>
      <div>
        <label className="label">Gravidade</label>
        <select name="gravidade" className="input" defaultValue={defaults?.gravidade ?? ''}>
          <option value="">—</option>
          {GRAVIDADES.map(g => <option key={g} value={g}>{g}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Observações</label>
        <textarea
          name="observacoes"
          rows={3}
          className="input resize-none"
          placeholder="Reação, cuidados, contato em caso de emergência…"
          defaultValue={defaults?.observacoes ?? ''}
        />
      </div>
      <button type="submit" disabled={isPending} className="btn-primary w-full">
        {isPending ? 'Salvando…' : 'Salvar'}
      </button>
    </form>
  )
}

// ── Medicamento Row ────────────────────────────────────────────────────────────

function MedicamentoRow({
  medicamento,
  onEditar,
  onExcluir,
  onExcluirAnexo,
}: {
  medicamento: MedicamentoDetail
  onEditar: () => void
  onExcluir: () => void
  onExcluirAnexo: (path: string) => void
}) {
  const vigencia = medicamento.uso_continuo
    ? 'Uso contínuo'
    : [medicamento.vigencia_inicio, medicamento.vigencia_fim].filter(Boolean).join(' — ') || null

  return (
    <div className="flex items-start gap-3 px-5 py-3 hover:bg-gray-50 group border-b border-gray-50 last:border-0">
      <div className="w-8 h-8 rounded-full bg-elos-50 flex items-center justify-center flex-shrink-0 mt-0.5">
        <i className="ti ti-pill text-sm text-elos-400" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm text-gray-800">{medicamento.nome}</p>
          {vigencia && <span className="badge badge-gray">{vigencia}</span>}
        </div>
        <div className="flex flex-wrap gap-3 mt-0.5 text-xs text-gray-400">
          {medicamento.posologia && <span>{medicamento.posologia}</span>}
          {medicamento.horarios.length > 0 && <span>Horários: {medicamento.horarios.join(', ')}</span>}
        </div>
        {medicamento.observacoes && (
          <p className="text-xs text-gray-400 mt-0.5">{medicamento.observacoes}</p>
        )}
        {medicamento.anexos.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {medicamento.anexos.map(a => (
              <span
                key={a.path}
                className="inline-flex items-center gap-1 text-xs bg-gray-50 border border-gray-100 rounded-lg pl-2 pr-1 py-1"
              >
                {a.url ? (
                  <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-elos-600 hover:underline truncate max-w-[10rem]">
                    <i className="ti ti-paperclip text-xs mr-0.5" aria-hidden="true" />
                    {a.nome}
                  </a>
                ) : (
                  <span className="text-gray-400 truncate max-w-[10rem]">{a.nome}</span>
                )}
                <button
                  type="button" title="Remover anexo"
                  onClick={() => onExcluirAnexo(a.path)}
                  className="p-0.5 text-gray-300 hover:text-red-500 rounded"
                >
                  <i className="ti ti-x text-xs" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 pt-0.5">
        <button
          type="button" title="Editar" onClick={onEditar}
          className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors"
        >
          <i className="ti ti-pencil text-sm" aria-hidden="true" />
        </button>
        <button
          type="button" title="Excluir" onClick={onExcluir}
          className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors"
        >
          <i className="ti ti-trash text-sm" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

// ── Medicamento Form ───────────────────────────────────────────────────────────

function MedicamentoForm({
  defaults,
  onSubmit,
  isPending,
}: {
  defaults?: Partial<MedicamentoDetail>
  onSubmit: (fd: FormData) => void
  isPending: boolean
}) {
  const [usoContinuo, setUsoContinuo] = useState(defaults?.uso_continuo ?? false)

  return (
    <form
      onSubmit={e => { e.preventDefault(); onSubmit(new FormData(e.currentTarget)) }}
      className="space-y-4"
    >
      <div>
        <label className="label">Medicamento *</label>
        <input
          name="nome" type="text" className="input"
          placeholder="Nome do medicamento"
          defaultValue={defaults?.nome ?? ''} required
        />
      </div>
      <div>
        <label className="label">Posologia</label>
        <input
          name="posologia" type="text" className="input"
          placeholder="Ex: 1 comprimido, 2x ao dia"
          defaultValue={defaults?.posologia ?? ''}
        />
      </div>
      <div>
        <label className="label">Horários</label>
        <input
          name="horarios" type="text" className="input"
          placeholder="Ex: 08:00, 13:00, 19:00"
          defaultValue={defaults?.horarios?.join(', ') ?? ''}
        />
      </div>
      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          name="uso_continuo"
          checked={usoContinuo}
          onChange={e => setUsoContinuo(e.target.checked)}
          className="w-4 h-4 rounded accent-elos-400"
        />
        <span className="text-sm text-gray-700">Uso contínuo</span>
      </label>
      {!usoContinuo && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Início vigência</label>
            <input name="vigencia_inicio" type="date" className="input" defaultValue={defaults?.vigencia_inicio ?? ''} />
          </div>
          <div>
            <label className="label">Fim vigência</label>
            <input name="vigencia_fim" type="date" className="input" defaultValue={defaults?.vigencia_fim ?? ''} />
          </div>
        </div>
      )}
      <div>
        <label className="label">Observações</label>
        <textarea
          name="observacoes"
          rows={2}
          className="input resize-none"
          placeholder="Cuidados, restrições, contato em caso de emergência…"
          defaultValue={defaults?.observacoes ?? ''}
        />
      </div>
      <div>
        <label className="label">Anexo (receita, laudo…)</label>
        <input name="anexo" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="input pt-1.5 text-sm text-gray-500" />
      </div>
      <button type="submit" disabled={isPending} className="btn-primary w-full">
        {isPending ? 'Salvando…' : 'Salvar'}
      </button>
    </form>
  )
}

// ── Componente principal ───────────────────────────────────────────────────────

export function AlunoDetailClient({
  aluno,
  responsaveis,
  matriculas,
  anosLetivos,
  series,
  segmentos,
  escolaId,
  alergias,
  medicamentos,
}: {
  aluno: AlunoDetail
  responsaveis: ResponsavelDetail[]
  matriculas: MatriculaDetail[]
  anosLetivos: AnoLetivoBasico[]
  series: SerieSegmento[]
  segmentos: string[]
  escolaId: string
  alergias: AlergiaDetail[]
  medicamentos: MedicamentoDetail[]
}) {
  const [openSection, setOpenSection] = useState<string | null>(null)
  const [formKey, setFormKey]         = useState(0)
  const [sheet, setSheet]             = useState<SheetState>(null)
  const [isPending, startTransition]  = useTransition()
  const [erroDados, setErroDados]     = useState('')
  const [erroResp, setErroResp]       = useState('')

  function toggleSection(id: string) {
    setOpenSection(prev => prev === id ? null : id)
  }

  // ── Dados gerais ──────────────────────────────────────────────────────────

  function handleSalvarDados(fd: FormData) {
    setErroDados('')
    startTransition(async () => {
      const result = await atualizarAluno(aluno.id, fd)
      if (result?.error) { setErroDados(result.error); return }
      setOpenSection(null)
    })
  }

  // ── Filiação ──────────────────────────────────────────────────────────────

  function handleSalvarResponsavel(fd: FormData) {
    setErroResp('')
    startTransition(async () => {
      let result: { error?: string } | undefined
      if (sheet?.tipo === 'novo-responsavel') {
        result = await criarResponsavel({
          aluno_id:               aluno.id,
          escola_id:              escolaId,
          nome:                   fd.get('nome') as string,
          cpf:                    (fd.get('cpf') as string) || undefined,
          telefone:               (fd.get('telefone') as string) || undefined,
          email:                  (fd.get('email') as string) || undefined,
          grau_parentesco:        fd.get('grau_parentesco') as string,
          responsavel_financeiro: fd.get('responsavel_financeiro') === 'on',
          falecido:               fd.get('falecido') === 'on',
        })
      } else if (sheet?.tipo === 'editar-responsavel') {
        result = await atualizarResponsavel(sheet.responsavel.id, aluno.id, fd)
      }
      if (result?.error) { setErroResp(result.error); return }
      setSheet(null)
    })
  }

  function handleExcluirResponsavel(respId: string) {
    if (!window.confirm('Confirmar exclusão do responsável?')) return
    startTransition(async () => { await removerResponsavel(respId, aluno.id) })
  }

  function handlePaisSeparados(valor: boolean) {
    startTransition(async () => { await setPaisSeparados(aluno.id, valor) })
  }

  // ── Matrículas ────────────────────────────────────────────────────────────

  function handleSalvarMatricula(fd: FormData) {
    startTransition(async () => {
      await salvarMatriculaAluno({
        aluno_id:            aluno.id,
        matricula_id:        sheet?.tipo === 'editar-matricula' ? sheet.matricula.id : undefined,
        escola_id:           escolaId,
        ano_letivo_id:       fd.get('ano_letivo_id') as string,
        segmento:            (fd.get('segmento') as string) || undefined,
        serie:               (fd.get('serie') as string) || undefined,
        turno:               (fd.get('turno') as string) || undefined,
        horario:             (fd.get('horario') as string) || undefined,
        inicio_vigencia:     (fd.get('inicio_vigencia') as string) || undefined,
        fim_vigencia:        (fd.get('fim_vigencia') as string) || undefined,
        qtd_parcelas:        parseInt(fd.get('qtd_parcelas')      as string) || 12,
        dia_vencimento:      parseInt(fd.get('dia_vencimento')    as string) || 10,
        valor_cheio:         parseFloat(fd.get('valor_cheio')         as string) || 0,
        desconto_pedagogico: parseFloat(fd.get('desconto_pedagogico') as string) || 0,
        valor_liquido:       parseFloat(fd.get('valor_liquido')       as string) || 0,
        valor_contaturno:    parseFloat(fd.get('valor_contaturno')    as string) || 0,
        desconto_contaturno: parseFloat(fd.get('desconto_contaturno') as string) || 0,
        observacao:          (fd.get('observacao') as string) || undefined,
        status:              (fd.get('status') as string) || 'pendente',
      })
      setSheet(null)
    })
  }

  function handleExcluirMatricula(matId: string) {
    if (!window.confirm('Confirmar exclusão desta matrícula? Esta ação não pode ser desfeita.')) return
    startTransition(async () => { await excluirMatriculaAluno(matId, aluno.id) })
  }

  function handleRescindir(mat: MatriculaDetail) {
    if (!window.confirm('Rescindir o contrato desta matrícula? O aluno ficará inativo e as mensalidades não pagas serão removidas.')) return
    startTransition(async () => {
      await rescindirMatricula(mat.id, aluno.id)
      setSheet(null)
    })
  }

  // Rematrícula: copia os dados da última matrícula como default
  function handleRematricular(mat: MatriculaDetail) {
    const anoAtualId = mat.ano_letivo_id
    const proximoAno = anosLetivos.find(a => a.ano === (mat.ano_letivo?.ano ?? 0) + 1)
    setSheet({
      tipo: 'nova-matricula',
      defaults: {
        ...mat,
        id:              '',
        ano_letivo_id:   proximoAno?.id ?? (anosLetivos.find(a => a.id !== anoAtualId)?.id ?? ''),
        turma_id:        null,
        turma:           null,
        status:          'pendente',
        data_rescisao:   null,
        inicio_vigencia: null,
        fim_vigencia:    null,
      },
    })
  }

  // ── Saúde: alergias ───────────────────────────────────────────────────────

  function handleSalvarAlergia(fd: FormData) {
    startTransition(async () => {
      if (sheet?.tipo === 'nova-alergia') {
        await criarAlergia({
          aluno_id:    aluno.id,
          escola_id:   escolaId,
          nome:        fd.get('nome') as string,
          gravidade:   (fd.get('gravidade') as string) || undefined,
          observacoes: (fd.get('observacoes') as string) || undefined,
        })
      } else if (sheet?.tipo === 'editar-alergia') {
        await atualizarAlergia(sheet.alergia.id, aluno.id, fd)
      }
      setSheet(null)
    })
  }

  function handleExcluirAlergia(alergiaId: string) {
    if (!window.confirm('Confirmar exclusão desta alergia?')) return
    startTransition(async () => { await removerAlergia(alergiaId, aluno.id) })
  }

  // ── Saúde: medicamentos ───────────────────────────────────────────────────

  function handleSalvarMedicamento(fd: FormData) {
    startTransition(async () => {
      if (sheet?.tipo === 'novo-medicamento') {
        await criarMedicamento(aluno.id, escolaId, fd)
      } else if (sheet?.tipo === 'editar-medicamento') {
        await atualizarMedicamento(sheet.medicamento.id, aluno.id, escolaId, fd)
      }
      setSheet(null)
    })
  }

  function handleExcluirMedicamento(medicamentoId: string) {
    if (!window.confirm('Confirmar exclusão deste medicamento?')) return
    startTransition(async () => { await removerMedicamento(medicamentoId, aluno.id) })
  }

  function handleExcluirAnexoMedicamento(medicamentoId: string, anexoPath: string) {
    if (!window.confirm('Confirmar exclusão deste anexo?')) return
    startTransition(async () => { await removerAnexoMedicamento(medicamentoId, aluno.id, anexoPath) })
  }

  // ── Subtítulos dos acordeões ──────────────────────────────────────────────

  const endResumo = [aluno.endereco?.cidade, aluno.endereco?.estado].filter(Boolean).join(' — ')
  const dadosSubtitle = [
    aluno.telefone,
    aluno.email,
    endResumo,
  ].filter(Boolean).join(' · ') || 'Clique para ver e editar'

  const nResp = responsaveis.length
  const respSubtitle = nResp === 0
    ? 'Nenhum responsável cadastrado'
    : `${nResp} responsável${nResp !== 1 ? 'is' : ''} cadastrado${nResp !== 1 ? 's' : ''}${aluno.pais_separados ? ' · pais separados' : ''}`

  const nMat = matriculas.length
  const nConf = matriculas.filter(m => m.status === 'confirmado').length
  const matSubtitle = nMat === 0
    ? 'Nenhuma matrícula'
    : `${nMat} matrícula${nMat !== 1 ? 's' : ''} · ${nConf} confirmada${nConf !== 1 ? 's' : ''}`

  const matriculaMaisRecente = matriculas[0]?.id

  const nAlergias = alergias.length
  const nMedicamentos = medicamentos.length
  const saudeSubtitle = nAlergias === 0 && nMedicamentos === 0
    ? 'Nenhum registro de saúde'
    : [
        nAlergias > 0 ? `${nAlergias} alergia${nAlergias !== 1 ? 's' : ''}` : null,
        nMedicamentos > 0 ? `${nMedicamentos} medicamento${nMedicamentos !== 1 ? 's' : ''}` : null,
      ].filter(Boolean).join(' · ')

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <div className="space-y-3">

        {/* Dados gerais */}
        <Accordion
          icon="ti-user"
          title="Dados gerais"
          subtitle={dadosSubtitle}
          open={openSection === 'dados-gerais'}
          onToggle={() => toggleSection('dados-gerais')}
        >
          <DadosGeraisForm
            key={formKey}
            aluno={aluno}
            onCancel={() => { setFormKey(k => k + 1); setOpenSection(null); setErroDados('') }}
            onSave={handleSalvarDados}
            isPending={isPending}
            erro={erroDados}
          />
        </Accordion>

        {/* Filiação */}
        <Accordion
          icon="ti-users"
          title="Filiação"
          subtitle={respSubtitle}
          open={openSection === 'filiacao'}
          onToggle={() => toggleSection('filiacao')}
        >
          <div>
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-50">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={aluno.pais_separados}
                  disabled={isPending}
                  onChange={e => handlePaisSeparados(e.target.checked)}
                  className="w-4 h-4 rounded accent-elos-400"
                />
                <span className="text-sm text-gray-700">Pais separados</span>
              </label>
              <button
                type="button"
                onClick={() => { setErroResp(''); setSheet({ tipo: 'novo-responsavel' }) }}
                className="btn-ghost btn-sm"
              >
                <i className="ti ti-plus text-sm" aria-hidden="true" />
                Novo
              </button>
            </div>

            {nResp > 0 && nResp < 2 && (
              <div className="mx-5 mt-3 mb-1 px-3 py-2 bg-amber-50 rounded-lg border border-amber-100">
                <p className="text-xs text-amber-600">
                  <i className="ti ti-info-circle mr-1" aria-hidden="true" />
                  Informe os dados de 2 responsáveis (filiação).
                </p>
              </div>
            )}

            {nResp > 0 ? (
              responsaveis.map(resp => (
                <ResponsavelRow
                  key={resp.id}
                  resp={resp}
                  onEditar={() => { setErroResp(''); setSheet({ tipo: 'editar-responsavel', responsavel: resp }) }}
                  onExcluir={() => handleExcluirResponsavel(resp.id)}
                />
              ))
            ) : (
              <div className="py-8 text-center">
                <i className="ti ti-user-off text-2xl text-gray-200 block mb-2" aria-hidden="true" />
                <p className="text-sm text-gray-400">Nenhum responsável cadastrado</p>
                <p className="text-xs text-gray-300 mt-1">Informe os dados de 2 responsáveis (filiação)</p>
              </div>
            )}
          </div>
        </Accordion>

        {/* Matrículas */}
        <Accordion
          icon="ti-school"
          title="Matrículas"
          subtitle={matSubtitle}
          open={openSection === 'matriculas'}
          onToggle={() => toggleSection('matriculas')}
        >
          <div>
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-50">
              <p className="text-xs text-gray-400">{matSubtitle}</p>
              <button
                type="button"
                onClick={() => setSheet({ tipo: 'nova-matricula' })}
                className="btn-ghost btn-sm"
                disabled={anosLetivos.length === 0}
                title={anosLetivos.length === 0 ? 'Cadastre um ano letivo em Configurações' : undefined}
              >
                <i className="ti ti-plus text-sm" aria-hidden="true" />
                Nova
              </button>
            </div>

            {anosLetivos.length === 0 && (
              <div className="mx-5 mt-3 mb-1 px-3 py-2 bg-amber-50 rounded-lg border border-amber-100">
                <p className="text-xs text-amber-600">
                  <i className="ti ti-info-circle mr-1" aria-hidden="true" />
                  Cadastre um ano letivo em Configurações para criar matrículas.
                </p>
              </div>
            )}

            {nMat > 0 ? (
              matriculas.map(mat => (
                <MatriculaRow
                  key={mat.id}
                  mat={mat}
                  alunoId={aluno.id}
                  ehMaisRecente={mat.id === matriculaMaisRecente}
                  onEditar={() => setSheet({ tipo: 'editar-matricula', matricula: mat })}
                  onExcluir={() => handleExcluirMatricula(mat.id)}
                  onRematricular={() => handleRematricular(mat)}
                />
              ))
            ) : (
              <div className="py-8 text-center">
                <i className="ti ti-certificate-off text-2xl text-gray-200 block mb-2" aria-hidden="true" />
                <p className="text-sm text-gray-400">Nenhuma matrícula cadastrada</p>
                <p className="text-xs text-gray-300 mt-1">Use o botão Nova para adicionar</p>
              </div>
            )}
          </div>
        </Accordion>

        {/* Saúde */}
        <Accordion
          icon="ti-heartbeat"
          title="Saúde"
          subtitle={saudeSubtitle}
          open={openSection === 'saude'}
          onToggle={() => toggleSection('saude')}
        >
          <div>
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-50">
              <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Alergias</p>
              <button
                type="button"
                onClick={() => setSheet({ tipo: 'nova-alergia' })}
                className="btn-ghost btn-sm"
              >
                <i className="ti ti-plus text-sm" aria-hidden="true" />
                Nova
              </button>
            </div>

            {nAlergias > 0 ? (
              alergias.map(a => (
                <AlergiaRow
                  key={a.id}
                  alergia={a}
                  onEditar={() => setSheet({ tipo: 'editar-alergia', alergia: a })}
                  onExcluir={() => handleExcluirAlergia(a.id)}
                />
              ))
            ) : (
              <div className="py-6 text-center">
                <p className="text-sm text-gray-400">Nenhuma alergia cadastrada</p>
              </div>
            )}

            <div className="flex items-center justify-between px-5 py-3 border-y border-gray-50 mt-2">
              <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Medicamentos</p>
              <button
                type="button"
                onClick={() => setSheet({ tipo: 'novo-medicamento' })}
                className="btn-ghost btn-sm"
              >
                <i className="ti ti-plus text-sm" aria-hidden="true" />
                Novo
              </button>
            </div>

            {nMedicamentos > 0 ? (
              medicamentos.map(m => (
                <MedicamentoRow
                  key={m.id}
                  medicamento={m}
                  onEditar={() => setSheet({ tipo: 'editar-medicamento', medicamento: m })}
                  onExcluir={() => handleExcluirMedicamento(m.id)}
                  onExcluirAnexo={path => handleExcluirAnexoMedicamento(m.id, path)}
                />
              ))
            ) : (
              <div className="py-6 text-center">
                <p className="text-sm text-gray-400">Nenhum medicamento cadastrado</p>
              </div>
            )}
          </div>
        </Accordion>

      </div>

      {/* Sheet: Filiação */}
      {(sheet?.tipo === 'novo-responsavel' || sheet?.tipo === 'editar-responsavel') && (
        <Sheet
          icon="ti-users"
          title={sheet.tipo === 'novo-responsavel' ? 'Novo responsável' : 'Editar responsável'}
          subtitle={sheet.tipo === 'editar-responsavel' ? sheet.responsavel.nome : 'Filiação'}
          onClose={() => setSheet(null)}
        >
          <ResponsavelForm
            key={sheet.tipo === 'editar-responsavel' ? sheet.responsavel.id : 'novo'}
            defaults={sheet.tipo === 'editar-responsavel' ? sheet.responsavel : undefined}
            onSubmit={handleSalvarResponsavel}
            isPending={isPending}
            erro={erroResp}
          />
        </Sheet>
      )}

      {/* Sheet: Matrícula */}
      {(sheet?.tipo === 'nova-matricula' || sheet?.tipo === 'editar-matricula') && (
        <Sheet
          icon="ti-school"
          title={sheet.tipo === 'nova-matricula'
            ? (sheet.defaults ? 'Rematrícula' : 'Nova matrícula')
            : 'Editar matrícula'}
          subtitle={sheet.tipo === 'nova-matricula' && sheet.defaults ? 'Dados copiados da última matrícula — revise e salve' : undefined}
          onClose={() => setSheet(null)}
        >
          <MatriculaForm
            key={sheet.tipo === 'editar-matricula' ? sheet.matricula.id : 'nova'}
            defaults={sheet.tipo === 'editar-matricula' ? sheet.matricula : sheet.defaults}
            anosLetivos={anosLetivos}
            series={series}
            segmentos={segmentos}
            onSubmit={handleSalvarMatricula}
            isPending={isPending}
            podeRescindir={sheet.tipo === 'editar-matricula' && sheet.matricula.status !== 'rescindido'}
            onRescindir={sheet.tipo === 'editar-matricula' ? () => handleRescindir(sheet.matricula) : undefined}
          />
        </Sheet>
      )}

      {/* Sheet: Alergia */}
      {(sheet?.tipo === 'nova-alergia' || sheet?.tipo === 'editar-alergia') && (
        <Sheet
          icon="ti-alert-triangle"
          title={sheet.tipo === 'nova-alergia' ? 'Nova alergia' : 'Editar alergia'}
          subtitle="Saúde"
          onClose={() => setSheet(null)}
        >
          <AlergiaForm
            key={sheet.tipo === 'editar-alergia' ? sheet.alergia.id : 'nova'}
            defaults={sheet.tipo === 'editar-alergia' ? sheet.alergia : undefined}
            onSubmit={handleSalvarAlergia}
            isPending={isPending}
          />
        </Sheet>
      )}

      {/* Sheet: Medicamento */}
      {(sheet?.tipo === 'novo-medicamento' || sheet?.tipo === 'editar-medicamento') && (
        <Sheet
          icon="ti-pill"
          title={sheet.tipo === 'novo-medicamento' ? 'Novo medicamento' : 'Editar medicamento'}
          subtitle="Saúde"
          onClose={() => setSheet(null)}
        >
          <MedicamentoForm
            key={sheet.tipo === 'editar-medicamento' ? sheet.medicamento.id : 'novo'}
            defaults={sheet.tipo === 'editar-medicamento' ? sheet.medicamento : undefined}
            onSubmit={handleSalvarMedicamento}
            isPending={isPending}
          />
        </Sheet>
      )}
    </>
  )
}
