'use client'

import { useState, useMemo, useTransition, useRef } from 'react'
import { iniciaisNome } from '@/lib/utils'
import { maskCpf, maskTelefone } from '@/lib/masks'
import { PERFIL_LABEL, SETORES_PADRAO_CONFIG, STATUS_REGISTRO_MAP, SITUACAO_MAP } from '@/lib/constants'
import {
  removerMembroSetorForm,
  ativarMembroSetorForm,
  excluirMembroSetorForm,
  editarMembroPerfilForm,
  editarConviteForm,
  cadastrarParaSetor,
  convidarMembroSetorForm,
  criarSetorPersonalizadoForm,
  adicionarSetorPadraoForm,
  editarSetorForm,
  ativarDesativarSetorForm,
  excluirSetorForm,
  adicionarContatoSetorForm,
  removerContatoSetorForm,
  criarFuncaoForm,
  excluirFuncaoForm,
} from '@/modules/setores/actions'
import { reenviarConvite, excluirConvitePermanente } from '@/modules/convites/actions'

// ── Types locais ──────────────────────────────────────────────────────────────

type Funcao = { id: string; nome: string; ativo: boolean }

type Membro = {
  id: string
  papel: string
  ativo: boolean
  usuario_id: string
  funcao_id?: string | null
  usuario: {
    id: string; nome: string; email: string; avatar_url: string | null; perfil: string
    ativo: boolean; status_registro: string
    data_admissao: string | null; data_desligamento: string | null
    telefone: string | null; cpf: string | null; data_nascimento: string | null
  } | null
}

type Convite = {
  id: string
  email: string
  nome: string | null
  status: string
  expira_em: string
  enviado: boolean
}

type Setor = {
  id: string
  slug: string
  nome: string
  icone: string
  tipo: 'padrao' | 'personalizado'
  ativo: boolean
  descricao?: string | null
  observacoes?: string | null
  telefones: string[]
  emails: string[]
  membros: Membro[]
  convites: Convite[]
  funcoes: Funcao[]
}

type Entrada = {
  tipo: 'membro' | 'convite'
  id: string
  nome: string
  email: string
  status: string
  registro: string
  original: Membro | Convite
}

type Sheet =
  | null
  | { tipo: 'novo';           setorId: string }
  | { tipo: 'editar-membro';  membroId: string;  setorId: string }
  | { tipo: 'editar-convite'; conviteId: string; setorId: string }
  | { tipo: 'editar-setor';   setorId: string }
  | { tipo: 'novo-setor' }

// ── Helpers visuais ───────────────────────────────────────────────────────────

function RegistroBadge({ status }: { status: string }) {
  const s = STATUS_REGISTRO_MAP[status] ?? { label: status, cls: 'badge badge-gray' }
  return <span className={s.cls}>{s.label}</span>
}

function SituacaoBadge({ ativo }: { ativo: boolean }) {
  const s = SITUACAO_MAP[ativo ? 'ativo' : 'inativo']
  return <span className={s.cls}>{s.label}</span>
}

function AvatarCircle({ nome, url }: { nome: string; url: string | null }) {
  if (url) return <img src={url} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
  return (
    <div className="w-9 h-9 rounded-full bg-elos-100 flex items-center justify-center text-xs text-elos-600 shrink-0">
      {iniciaisNome(nome)}
    </div>
  )
}

// ── Linha de membro ───────────────────────────────────────────────────────────

function MembroRow({ setor, m, onEditar }: { setor: Setor; m: Membro; onEditar: () => void }) {
  const nome    = m.usuario?.nome  ?? '(sem nome)'
  const email   = m.usuario?.email ?? ''
  const funcao  = setor.funcoes.find(f => f.id === m.funcao_id)

  const statusRegistro = m.usuario?.status_registro ?? 'registrado'
  const podeConvidar   = statusRegistro === 'registrado' || statusRegistro === 'convidado'

  return (
    <div
      className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 group border-b border-gray-50 last:border-0 cursor-pointer"
      onClick={onEditar}
    >
      <AvatarCircle nome={nome} url={m.usuario?.avatar_url ?? null} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm text-gray-800">{nome}</p>
          <RegistroBadge status={statusRegistro} />
          <SituacaoBadge ativo={m.ativo} />
        </div>
        <p className="text-xs text-gray-400 truncate mt-0.5">
          {email}
          {(funcao || m.usuario?.perfil) && (
            <> · {funcao ? funcao.nome : (PERFIL_LABEL[m.usuario?.perfil ?? ''] ?? m.usuario?.perfil)}</>
          )}
          {m.papel === 'responsavel' && <span className="text-elos-400"> · responsável</span>}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0" onClick={e => e.stopPropagation()}>
        <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <button type="button" title="Editar" onClick={onEditar} className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors">
            <i className="ti ti-pencil text-sm" />
          </button>
          {m.ativo ? (
            <form action={removerMembroSetorForm}>
              <input type="hidden" name="setor_id"   value={setor.id} />
              <input type="hidden" name="usuario_id" value={m.usuario_id} />
              <button type="submit" title="Desativar" className="p-1.5 text-gray-400 hover:text-amber-500 rounded transition-colors">
                <i className="ti ti-circle-off text-sm" />
              </button>
            </form>
          ) : (
            <form action={ativarMembroSetorForm}>
              <input type="hidden" name="setor_id"   value={setor.id} />
              <input type="hidden" name="usuario_id" value={m.usuario_id} />
              <button type="submit" title="Reativar" className="p-1.5 text-gray-400 hover:text-elos-400 rounded transition-colors">
                <i className="ti ti-circle-check text-sm" />
              </button>
            </form>
          )}
          <form action={excluirMembroSetorForm}>
            <input type="hidden" name="setor_id"   value={setor.id} />
            <input type="hidden" name="usuario_id" value={m.usuario_id} />
            <button type="submit" title="Excluir do setor" className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors">
              <i className="ti ti-trash text-sm" />
            </button>
          </form>
        </div>

        {podeConvidar && (
          <form action={convidarMembroSetorForm as any}>
            <input type="hidden" name="setor_id"   value={setor.id} />
            <input type="hidden" name="usuario_id" value={m.usuario_id} />
            <button
              type="submit"
              className="flex items-center gap-1 text-xs text-elos-600 hover:text-elos-400 font-medium px-2 py-1 rounded-lg border border-elos-200 hover:border-elos-100 transition-colors"
            >
              <i className="ti ti-send text-xs" />
              {statusRegistro === 'registrado' ? 'Convidar' : 'Reenviar'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

// ── Linha de convite ──────────────────────────────────────────────────────────

function ConviteRow({ c, onEditar }: { c: Convite; onEditar: () => void }) {
  const nome  = c.nome ?? c.email
  const email = c.nome ? c.email : ''

  const statusVisual = !c.enviado ? 'registrado'
    : c.status === 'pendente' ? 'convidado'
    : c.status

  const podeEditar  = c.status !== 'cancelado'
  const podeConvite = c.status !== 'cancelado'
  const labelConvite = !c.enviado ? 'Convidar' : 'Reenviar'

  return (
    <div className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 group border-b border-gray-50 last:border-0">
      <div className="w-9 h-9 rounded-full bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0">
        <i className="ti ti-user-clock text-sm text-amber-400" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-gray-700 truncate">{nome}</p>
        {email && <p className="text-xs text-gray-400 truncate">{email}</p>}
      </div>
      <RegistroBadge status={statusVisual} />
      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
        <div className="flex gap-0.5">
          {podeEditar && (
            <button type="button" title="Editar dados" onClick={onEditar} className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors">
              <i className="ti ti-pencil text-sm" />
            </button>
          )}
          <form action={excluirConvitePermanente.bind(null, c.id) as any}>
            <button type="submit" title="Excluir" className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors">
              <i className="ti ti-trash text-sm" />
            </button>
          </form>
        </div>
        {podeConvite && (
          <>
            <div className="w-px h-4 bg-gray-200" />
            <form action={reenviarConvite.bind(null, c.id) as any}>
              <button type="submit" className="flex items-center gap-1 text-xs text-elos-600 hover:text-elos-400 font-medium px-2 py-1 rounded-lg border border-elos-200 hover:border-elos-100 transition-colors">
                <i className="ti ti-send text-xs" />
                {labelConvite}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}

// ── Accordion de setor ────────────────────────────────────────────────────────

function SetorPanel({
  setor, entradas, isOpen, onToggle, onNovo, onEditar, onEditarMembro, onEditarConvite, semFiltro,
}: {
  setor: Setor
  entradas: Entrada[]
  isOpen: boolean
  onToggle: () => void
  onNovo: () => void
  onEditar: () => void
  onEditarMembro: (m: Membro) => void
  onEditarConvite: (c: Convite) => void
  semFiltro: boolean
}) {
  const nAtivos      = setor.membros.filter(m => m.ativo).length
  const nInativos    = setor.membros.filter(m => !m.ativo).length
  const nRegistrados = setor.membros.filter(m => m.usuario?.status_registro === 'registrado').length
    + setor.convites.filter(c => !c.enviado).length
  const nConvidados  = setor.membros.filter(m => m.usuario?.status_registro === 'convidado').length
    + setor.convites.filter(c => c.enviado && c.status === 'pendente').length

  const resumo = [
    nAtivos      > 0 ? `${nAtivos} ativo${nAtivos !== 1 ? 's' : ''}`                 : null,
    nInativos    > 0 ? `${nInativos} inativo${nInativos !== 1 ? 's' : ''}`           : null,
    nRegistrados > 0 ? `${nRegistrados} registrado${nRegistrados !== 1 ? 's' : ''}` : null,
    nConvidados  > 0 ? `${nConvidados} convidado${nConvidados !== 1 ? 's' : ''}`     : null,
  ].filter(Boolean).join(' · ') || 'Sem membros'

  return (
    <div className={`card overflow-hidden ${!setor.ativo ? 'opacity-60' : ''}`}>
      <div className={`flex items-center gap-3 px-4 py-3.5 transition-colors ${isOpen ? 'bg-elos-50' : 'hover:bg-gray-50'}`}>
        <button type="button" onClick={onToggle} className="flex items-center gap-3 flex-1 min-w-0 text-left">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isOpen ? 'bg-white' : 'bg-elos-50'}`}>
            <i className={`ti ${setor.icone} text-lg text-elos-400`} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className={`text-sm font-medium ${isOpen ? 'text-elos-600' : 'text-gray-800'}`}>{setor.nome}</p>
              {!setor.ativo && <span className="badge badge-gray text-[10px]">Inativo</span>}
              {setor.tipo === 'personalizado' && <span className="badge badge-blue text-[10px]">Personalizado</span>}
            </div>
            <p className="text-xs text-elos-400">{resumo}</p>
          </div>
        </button>

        <button
          type="button"
          title="Configurações do setor"
          onClick={e => { e.stopPropagation(); onEditar() }}
          className="p-1.5 text-gray-300 hover:text-elos-600 rounded transition-colors shrink-0"
        >
          <i className="ti ti-settings text-sm" />
        </button>

        {setor.ativo && (
          <button
            type="button"
            onClick={e => { e.stopPropagation(); onNovo() }}
            className="text-sm text-elos-600 hover:text-elos-400 font-medium shrink-0 px-1 whitespace-nowrap"
          >
            + Associar membro
          </button>
        )}

        <button type="button" onClick={onToggle} className="p-1 text-gray-300 shrink-0">
          <i className={`ti ti-chevron-down text-sm transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {isOpen && (
        <div className="border-t border-gray-100">
          {entradas.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8 italic">
              {semFiltro ? 'Nenhum membro neste setor.' : 'Nenhum resultado para este filtro.'}
            </p>
          ) : entradas.map(e =>
              e.tipo === 'membro'
                ? <MembroRow key={e.id} setor={setor} m={e.original as Membro} onEditar={() => onEditarMembro(e.original as Membro)} />
                : <ConviteRow key={e.id} c={e.original as Convite} onEditar={() => onEditarConvite(e.original as Convite)} />
            )
          }
        </div>
      )}
    </div>
  )
}

// ── Sheet genérico ────────────────────────────────────────────────────────────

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

// ── Campos de pessoa ──────────────────────────────────────────────────────────

function CamposPessoa({ defaults, showEmail, funcoes, showDatas = false, showFoto = false }: {
  defaults?: {
    nome?: string; email?: string; telefone?: string; cpf?: string; data_nascimento?: string
    funcao_id?: string | null; data_admissao?: string; data_desligamento?: string
  }
  showEmail?: boolean
  funcoes?: Funcao[]
  showDatas?: boolean
  showFoto?: boolean
}) {
  const funcoesAtivas = (funcoes ?? []).filter(f => f.ativo)

  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="col-span-2">
        <label className="label">Nome *</label>
        <input name="nome" type="text" className="input" placeholder="Nome completo" defaultValue={defaults?.nome ?? ''} required />
      </div>
      {funcoesAtivas.length > 0 && (
        <div className="col-span-2">
          <label className="label">Função no setor</label>
          <select name="funcao_id" className="input" defaultValue={defaults?.funcao_id ?? ''}>
            <option value="">Selecionar função…</option>
            {funcoesAtivas.map(f => (
              <option key={f.id} value={f.id}>{f.nome}</option>
            ))}
          </select>
        </div>
      )}
      {showEmail !== false && (
        <div className="col-span-2">
          <label className="label">E-mail *</label>
          <input name="email" type="email" className="input" placeholder="email@exemplo.com" defaultValue={defaults?.email ?? ''} required />
        </div>
      )}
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
      {showDatas && (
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
      )}
      {showFoto && (
        <div className="col-span-2">
          <label className="label">Foto</label>
          <input name="foto" type="file" accept="image/jpeg,image/png,image/webp" className="input pt-1.5 text-sm text-gray-500" />
        </div>
      )}
    </div>
  )
}

// ── Lista de contatos inline ───────────────────────────────────────────────────

function ListaContatos({ setorId, tipo, itens, isPending }: {
  setorId: string
  tipo: 'telefone' | 'email'
  itens: string[]
  isPending: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="space-y-2">
      {itens.map(valor => (
        <div key={valor} className="flex items-center gap-2">
          <span className="flex-1 text-sm text-gray-700 bg-gray-50 rounded-lg px-3 py-2">{valor}</span>
          <form action={removerContatoSetorForm}>
            <input type="hidden" name="setor_id" value={setorId} />
            <input type="hidden" name="tipo"     value={tipo} />
            <input type="hidden" name="valor"    value={valor} />
            <button type="submit" disabled={isPending} className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors">
              <i className="ti ti-x text-sm" />
            </button>
          </form>
        </div>
      ))}
      <form action={adicionarContatoSetorForm} onSubmit={() => { setTimeout(() => { if (inputRef.current) inputRef.current.value = '' }, 100) }}>
        <input type="hidden" name="setor_id" value={setorId} />
        <input type="hidden" name="tipo"     value={tipo} />
        <div className="flex gap-2">
          <input
            ref={inputRef}
            name="valor"
            type={tipo === 'email' ? 'email' : 'tel'}
            className="input flex-1"
            placeholder={tipo === 'telefone' ? '(11) 99999-9999' : 'email@setor.com'}
            onChange={tipo === 'telefone' ? e => { e.target.value = maskTelefone(e.target.value) } : undefined}
          />
          <button type="submit" disabled={isPending} className="btn-secondary shrink-0">
            <i className="ti ti-plus text-sm" />
          </button>
        </div>
      </form>
    </div>
  )
}

// ── Lista de funções inline ────────────────────────────────────────────────────

function ListaFuncoes({ setorId, funcoes, isPending }: {
  setorId: string
  funcoes: Funcao[]
  isPending: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="space-y-2">
      {funcoes.map(f => (
        <div key={f.id} className="flex items-center gap-2">
          <span className="flex-1 text-sm text-gray-700 bg-gray-50 rounded-lg px-3 py-2">{f.nome}</span>
          <form action={excluirFuncaoForm}>
            <input type="hidden" name="funcao_id" value={f.id} />
            <button type="submit" disabled={isPending} className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors">
              <i className="ti ti-x text-sm" />
            </button>
          </form>
        </div>
      ))}
      <form action={criarFuncaoForm} onSubmit={() => { setTimeout(() => { if (inputRef.current) inputRef.current.value = '' }, 100) }}>
        <input type="hidden" name="setor_id" value={setorId} />
        <div className="flex gap-2">
          <input ref={inputRef} name="nome" type="text" className="input flex-1" placeholder="Ex: Coordenadora Pedagógica" />
          <button type="submit" disabled={isPending} className="btn-secondary shrink-0">
            <i className="ti ti-plus text-sm" />
          </button>
        </div>
      </form>
    </div>
  )
}

// ── Componente principal ───────────────────────────────────────────────────────

export function SetoresClient({ setores }: { setores: Setor[] }) {
  const [openIds, setOpenIds]           = useState<Set<string>>(new Set())
  const [busca, setBusca]               = useState('')
  const [filtroRegistro, setFiltroRegistro] = useState('todos')
  const [filtroSituacao, setFiltroSituacao] = useState('ativo')
  const [sheet, setSheet]               = useState<Sheet>(null)
  const [sheetErro, setSheetErro]       = useState<string | null>(null)
  const [isPending, startTransition]    = useTransition()
  const [novoSetorTipo, setNovoSetorTipo] = useState<'padrao' | 'personalizado'>('padrao')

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

  function submitSheetSemFechar(action: (fd: FormData) => Promise<unknown>, e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setSheetErro(null)
    startTransition(async () => {
      const result = await action(fd) as any
      if (result?.error) setSheetErro(result.error)
    })
  }

  const semFiltro = busca === '' && filtroRegistro === 'todos' && filtroSituacao === 'ativo'

  // Slugs de setores padrão já adicionados à escola
  const slugsExistentes = useMemo(() => new Set(setores.map(s => s.slug)), [setores])

  // Setores padrão disponíveis para adicionar (não existem ainda na escola)
  const setoresPadraoDisponiveis = useMemo(
    () => SETORES_PADRAO_CONFIG.filter(s => !slugsExistentes.has(s.slug)),
    [slugsExistentes]
  )

  const setoresComEntradas = useMemo(() =>
    [...setores].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(setor => {
      const entradas = [
        ...setor.membros.map(m => ({
          tipo:     'membro' as const,
          id:       `m-${m.id}`,
          nome:     m.usuario?.nome  ?? '',
          email:    m.usuario?.email ?? '',
          status:   m.ativo ? 'ativo' : 'inativo',
          registro: m.usuario?.status_registro ?? 'registrado',
          original: m,
        })),
        ...setor.convites.map(c => ({
          tipo:     'convite' as const,
          id:       `c-${c.id}`,
          nome:     c.nome  ?? '',
          email:    c.email,
          status:   'ativo',
          registro: !c.enviado ? 'registrado' : c.status === 'pendente' ? 'convidado' : c.status,
          original: c,
        })),
      ] as Entrada[]

      const filtradas = entradas.filter(e => {
        const textMatch = !busca ||
          e.nome.toLowerCase().includes(busca.toLowerCase()) ||
          e.email.toLowerCase().includes(busca.toLowerCase())
        const registroMatch = filtroRegistro === 'todos' || e.registro === filtroRegistro
        const situacaoMatch = filtroSituacao === 'todos' || e.status === filtroSituacao
        return textMatch && registroMatch && situacaoMatch
      })

      return { setor, entradas: filtradas }
    }),
  [setores, busca, filtroRegistro, filtroSituacao])

  // O filtro de situação vale também para o próprio setor: um setor fora da
  // situação escolhida só aparece se tiver membros que passem no filtro.
  const setoresVisiveis = useMemo(() =>
    setoresComEntradas.filter(({ setor, entradas }) => {
      if (filtroSituacao === 'todos') return true
      const situacaoSetor = setor.ativo ? 'ativo' : 'inativo'
      return situacaoSetor === filtroSituacao || entradas.length > 0
    }),
  [setoresComEntradas, filtroSituacao])

  const isOpen = (id: string) => {
    if (!semFiltro) return (setoresComEntradas.find(s => s.setor.id === id)?.entradas.length ?? 0) > 0
    return openIds.has(id)
  }

  const toggleOpen = (id: string) => {
    setOpenIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  // Helpers para buscar setor/membro/convite pelo ID armazenado no sheet
  const getSetor = (id: string) => setores.find(s => s.id === id)
  const getMembro = (setorId: string, membroId: string) =>
    setores.find(s => s.id === setorId)?.membros.find(m => m.id === membroId)
  const getConvite = (setorId: string, conviteId: string) =>
    setores.find(s => s.id === setorId)?.convites.find(c => c.id === conviteId)

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Setores</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            Grupos permanentes de atendimento — pessoas mudam, o setor e seu histórico permanecem
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSheet({ tipo: 'novo-setor' })}
          className="btn-primary"
        >
          <i className="ti ti-plus text-sm" />
          Novo setor
        </button>
      </div>

      <div className="page-body space-y-4">
        {/* Barra de ferramentas */}
        <div className="flex gap-3">
          <div className="relative flex-1">
            <i className="ti ti-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none text-sm" />
            <input
              type="text" value={busca} onChange={e => setBusca(e.target.value)}
              placeholder="Buscar por nome ou e-mail…" className="input pl-9"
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

        {/* Lista de setores */}
        <div className="space-y-2">
          {setoresVisiveis.map(({ setor, entradas }) => (
            <SetorPanel
              key={setor.id}
              setor={setor}
              entradas={entradas}
              isOpen={isOpen(setor.id)}
              onToggle={() => toggleOpen(setor.id)}
              onNovo={() => setSheet({ tipo: 'novo', setorId: setor.id })}
              onEditar={() => setSheet({ tipo: 'editar-setor', setorId: setor.id })}
              onEditarMembro={m  => setSheet({ tipo: 'editar-membro',  membroId: m.id,  setorId: setor.id })}
              onEditarConvite={c => setSheet({ tipo: 'editar-convite', conviteId: c.id, setorId: setor.id })}
              semFiltro={semFiltro}
            />
          ))}
        </div>
      </div>

      {/* ── Sheet: Novo membro ──────────────────────────────────────────────── */}
      {sheet?.tipo === 'novo' && (() => {
        const setor = getSetor(sheet.setorId)
        if (!setor) return null
        return (
          <Sheet title={setor.nome} subtitle="Novo colaborador — o convite pode ser enviado depois" icone={setor.icone} erro={sheetErro} onClose={() => { setSheet(null); setSheetErro(null) }}>
            <form onSubmit={e => submitSheet(cadastrarParaSetor, e)} className="space-y-4">
              <input type="hidden" name="setor_id" value={setor.id} />
              <CamposPessoa funcoes={setor.funcoes} showDatas showFoto />
              <button type="submit" disabled={isPending} className="btn-primary w-full">
                {isPending ? 'Salvando…' : 'Salvar'}
              </button>
            </form>
          </Sheet>
        )
      })()}

      {/* ── Sheet: Editar convite ───────────────────────────────────────────── */}
      {sheet?.tipo === 'editar-convite' && (() => {
        const setor   = getSetor(sheet.setorId)
        const convite = getConvite(sheet.setorId, sheet.conviteId)
        if (!setor || !convite) return null
        return (
          <Sheet title={convite.nome ?? convite.email} subtitle={`${setor.nome} — editar dados do convite`} icone={setor.icone} erro={sheetErro} onClose={() => { setSheet(null); setSheetErro(null) }}>
            <form onSubmit={e => submitSheet(editarConviteForm, e)} className="space-y-4">
              <input type="hidden" name="convite_id" value={convite.id} />
              <CamposPessoa defaults={{ nome: convite.nome ?? '', email: convite.email }} funcoes={setor.funcoes} />
              <button type="submit" disabled={isPending} className="btn-primary w-full">
                {isPending ? 'Salvando…' : 'Salvar alterações'}
              </button>
            </form>
          </Sheet>
        )
      })()}

      {/* ── Sheet: Editar membro ────────────────────────────────────────────── */}
      {sheet?.tipo === 'editar-membro' && (() => {
        const setor  = getSetor(sheet.setorId)
        const membro = getMembro(sheet.setorId, sheet.membroId)
        if (!setor || !membro) return null
        return (
          <Sheet title={membro.usuario?.nome ?? '(sem nome)'} subtitle={`${setor.nome} — editar dados do colaborador`} icone={setor.icone} erro={sheetErro} onClose={() => { setSheet(null); setSheetErro(null) }}>
            <form onSubmit={e => submitSheet(editarMembroPerfilForm, e)} className="space-y-4">
              <input type="hidden" name="usuario_id" value={membro.usuario_id} />
              <input type="hidden" name="setor_id"   value={setor.id} />
              <CamposPessoa
                showDatas
                showFoto
                defaults={{
                  nome:              membro.usuario?.nome ?? '',
                  email:             membro.usuario?.email ?? '',
                  telefone:          membro.usuario?.telefone ?? '',
                  cpf:               membro.usuario?.cpf ?? '',
                  data_nascimento:   membro.usuario?.data_nascimento ?? '',
                  data_admissao:     membro.usuario?.data_admissao ?? '',
                  data_desligamento: membro.usuario?.data_desligamento ?? '',
                  funcao_id:         membro.funcao_id,
                }}
                funcoes={setor.funcoes}
              />
              <button type="submit" disabled={isPending} className="btn-primary w-full">
                {isPending ? 'Salvando…' : 'Salvar alterações'}
              </button>
            </form>
          </Sheet>
        )
      })()}

      {/* ── Sheet: Configurações do setor ───────────────────────────────────── */}
      {sheet?.tipo === 'editar-setor' && (() => {
        const setor = getSetor(sheet.setorId)
        if (!setor) return null
        return (
          <Sheet title={setor.nome} subtitle="Configurações do setor" icone={setor.icone} erro={sheetErro} onClose={() => { setSheet(null); setSheetErro(null) }}>
            <div className="space-y-6">

              {/* Dados básicos — o botão Salvar fica no final da tela */}
              <form id="form-editar-setor" onSubmit={e => submitSheet(editarSetorForm, e)} className="space-y-3">
                <input type="hidden" name="setor_id" value={setor.id} />
                {setor.tipo === 'personalizado' && (
                  <div>
                    <label className="label">Nome do setor</label>
                    <input name="nome" type="text" className="input" defaultValue={setor.nome} required />
                  </div>
                )}
                <div>
                  <label className="label">Descrição</label>
                  <textarea name="descricao" className="input" rows={2} placeholder="Finalidade ou responsabilidades do setor…" defaultValue={setor.descricao ?? ''} />
                </div>
                <div>
                  <label className="label">Observações gerais</label>
                  <textarea name="observacoes" className="input" rows={3} placeholder="Anotações internas sobre o setor…" defaultValue={setor.observacoes ?? ''} />
                </div>
              </form>

              <hr className="border-gray-100" />

              {/* Telefones */}
              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Telefones</p>
                <ListaContatos setorId={setor.id} tipo="telefone" itens={setor.telefones} isPending={isPending} />
              </div>

              <hr className="border-gray-100" />

              {/* E-mails */}
              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">E-mails</p>
                <ListaContatos setorId={setor.id} tipo="email" itens={setor.emails} isPending={isPending} />
              </div>

              <hr className="border-gray-100" />

              {/* Funções/cargos */}
              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Funções / Cargos</p>
                <p className="text-xs text-gray-400 mb-3">Defina os cargos deste setor. Ao cadastrar um membro, você pode indicar a função.</p>
                <ListaFuncoes setorId={setor.id} funcoes={setor.funcoes} isPending={isPending} />
              </div>

              <hr className="border-gray-100" />

              {/* Ativar / desativar */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Situação</p>
                <form action={ativarDesativarSetorForm}>
                  <input type="hidden" name="setor_id" value={setor.id} />
                  <input type="hidden" name="ativo" value={setor.ativo ? 'false' : 'true'} />
                  <button type="submit" disabled={isPending} className={setor.ativo ? 'btn-ghost text-amber-600 hover:text-amber-700' : 'btn-ghost text-elos-600'}>
                    <i className={`ti ${setor.ativo ? 'ti-circle-off' : 'ti-circle-check'} text-sm mr-1`} />
                    {setor.ativo ? 'Desativar setor' : 'Reativar setor'}
                  </button>
                </form>

                {setor.tipo === 'personalizado' && (
                  <form action={excluirSetorForm as any} onSubmit={e => {
                    if (!confirm(`Excluir o setor "${setor.nome}" permanentemente? Esta ação não pode ser desfeita.`)) e.preventDefault()
                    else { setSheet(null) }
                  }}>
                    <input type="hidden" name="setor_id" value={setor.id} />
                    <button type="submit" disabled={isPending} className="btn-ghost text-red-500 hover:text-red-600">
                      <i className="ti ti-trash text-sm mr-1" />
                      Excluir setor
                    </button>
                  </form>
                )}
              </div>

              <button type="submit" form="form-editar-setor" disabled={isPending} className="btn-primary w-full">
                {isPending ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </Sheet>
        )
      })()}

      {/* ── Sheet: Novo setor ───────────────────────────────────────────────── */}
      {sheet?.tipo === 'novo-setor' && (
        <Sheet title="Novo setor" subtitle="Adicione um setor padrão ou crie um personalizado" icone="ti-building" erro={sheetErro} onClose={() => { setSheet(null); setSheetErro(null) }}>
          <div className="space-y-5">
            {/* Tabs */}
            <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setNovoSetorTipo('padrao')}
                className={`flex-1 text-sm py-1.5 rounded-lg transition-colors ${novoSetorTipo === 'padrao' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Padrão
              </button>
              <button
                type="button"
                onClick={() => setNovoSetorTipo('personalizado')}
                className={`flex-1 text-sm py-1.5 rounded-lg transition-colors ${novoSetorTipo === 'personalizado' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Personalizado
              </button>
            </div>

            {/* Lista de setores padrão disponíveis */}
            {novoSetorTipo === 'padrao' && (
              <div className="space-y-2">
                {setoresPadraoDisponiveis.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-6 italic">Todos os setores padrão já foram adicionados.</p>
                ) : setoresPadraoDisponiveis.map(config => (
                  <form
                    key={config.slug}
                    onSubmit={e => submitSheet(adicionarSetorPadraoForm as any, e)}
                  >
                    <input type="hidden" name="slug" value={config.slug} />
                    <button
                      type="submit"
                      disabled={isPending}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-gray-100 hover:border-elos-100 hover:bg-elos-50 transition-colors text-left"
                    >
                      <div className="w-9 h-9 rounded-xl bg-elos-50 flex items-center justify-center shrink-0">
                        <i className={`ti ${config.icone} text-lg text-elos-400`} />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm text-gray-800">{config.nome}</p>
                      </div>
                      {isPending
                        ? <i className="ti ti-loader-2 text-sm text-elos-400 animate-spin" />
                        : <i className="ti ti-plus text-sm text-elos-400" />}
                    </button>
                  </form>
                ))}
              </div>
            )}

            {/* Formulário de setor personalizado */}
            {novoSetorTipo === 'personalizado' && (
              <form onSubmit={e => submitSheet(criarSetorPersonalizadoForm, e)} className="space-y-4">
                <div>
                  <label className="label">Nome do setor *</label>
                  <input name="nome" type="text" className="input" placeholder="Ex: Marketing, TI, RH…" required />
                </div>
                <div>
                  <label className="label">Descrição</label>
                  <textarea name="descricao" className="input" rows={2} placeholder="Finalidade ou responsabilidades…" />
                </div>
                <button type="submit" disabled={isPending} className="btn-primary w-full">
                  {isPending ? 'Criando…' : 'Criar setor'}
                </button>
              </form>
            )}
          </div>
        </Sheet>
      )}
    </>
  )
}
