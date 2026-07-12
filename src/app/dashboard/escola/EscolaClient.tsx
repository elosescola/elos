'use client'

import { useState, useTransition, useRef } from 'react'
import {
  editarEscolaDados,
  enviarDocumento,
  gerarLinkDownload,
  excluirDocumento,
} from '@/modules/escola/actions'
import { SEGMENTOS_EDUCACIONAIS, TURNOS_ESCOLA_CONFIG } from '@/lib/constants'
import { maskTelefone, maskCnpj, maskCep } from '@/lib/masks'

type Endereco = { rua?: string; numero?: string; bairro?: string; cidade?: string; estado?: string; cep?: string } | null
type Turno = { segmento: string; slug: string; hora_inicio: string; hora_fim: string }
type Escola = {
  id: string; nome: string; email: string; telefone: string | null
  cnpj: string | null; logo_url: string | null; slug: string
  plano: string; status_assinatura: string; trial_fim: string | null
  segmentos: string[]; turnos: Turno[]; endereco: Endereco
  instagram_url: string | null; site_url: string | null
}
type Documento = {
  id: string; nome: string; tipo_arquivo: string | null
  tamanho_bytes: number | null; interno: boolean
  segmentos: string[]; criado_em: string
}

function formatBytes(bytes: number | null) {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function turnoLabel(slug: string) {
  return TURNOS_ESCOLA_CONFIG.find(t => t.slug === slug)?.label ?? slug
}

// ── Sheet deslizante ──────────────────────────────────────────────────────────

function Sheet({
  title, subtitle, icon, onClose, children,
}: {
  title: string; subtitle: string; icon: string; onClose: () => void; children: React.ReactNode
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
                <i className={`ti ${icon} text-base text-elos-400`} />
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

// ── Dados da escola ───────────────────────────────────────────────────────────

function EscolaForm({ escola }: { escola: Escola }) {
  const [editing, setEditing]  = useState(false)
  const [erro, setErro]        = useState<string | null>(null)
  const [pending, start]       = useTransition()
  const formRef                = useRef<HTMLFormElement>(null)
  const endereco                = escola.endereco ?? {}
  const [segmentosAtivos, setSegmentosAtivos] = useState<Set<string>>(
    () => new Set(escola.segmentos)
  )
  // Chave composta "índice-do-segmento__slug" — usa o índice (ASCII-safe) em
  // vez do nome do segmento acentuado, que não sobrevive intacto como nome de
  // campo na serialização de FormData das Server Actions.
  const [turnosAtivos, setTurnosAtivos] = useState<Set<string>>(
    () => new Set(escola.turnos.map(t => `${SEGMENTOS_EDUCACIONAIS.indexOf(t.segmento as typeof SEGMENTOS_EDUCACIONAIS[number])}__${t.slug}`))
  )

  function toggleSegmento(seg: string) {
    setSegmentosAtivos(prev => {
      const next = new Set(prev)
      next.has(seg) ? next.delete(seg) : next.add(seg)
      return next
    })
  }

  function toggleTurno(chave: string) {
    setTurnosAtivos(prev => {
      const next = new Set(prev)
      next.has(chave) ? next.delete(chave) : next.add(chave)
      return next
    })
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    const fd = new FormData(formRef.current!)
    start(async () => {
      const r = await editarEscolaDados(fd)
      if (r && 'error' in r) setErro(r.error ?? null)
      else setEditing(false)
    })
  }

  if (!editing) {
    return (
      <div className="space-y-4">
        {/* Logo */}
        <div className="flex items-center gap-3">
          {escola.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={escola.logo_url} alt={`Logo de ${escola.nome}`} className="w-14 h-14 rounded-xl object-cover border border-gray-100" />
          ) : (
            <div className="w-14 h-14 rounded-xl bg-elos-50 flex items-center justify-center">
              <i className="ti ti-school text-2xl text-elos-400" />
            </div>
          )}
          <div>
            <span className="text-xs text-gray-400 uppercase tracking-wide block">Logo</span>
            <span className="text-sm text-gray-600">{escola.logo_url ? 'Definida' : 'Não definida'}</span>
          </div>
        </div>

        {/* Segmentos */}
        {escola.segmentos.length > 0 && (
          <div>
            <span className="text-xs text-gray-400 uppercase tracking-wide block mb-1.5">Segmentos de atuação</span>
            <div className="flex flex-wrap gap-1.5">
              {escola.segmentos.map(s => (
                <span key={s} className="badge badge-green">{s}</span>
              ))}
            </div>
          </div>
        )}

        {/* Dados básicos */}
        <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
          <div><span className="text-gray-400 text-xs">Nome</span><p className="text-gray-800">{escola.nome}</p></div>
          <div><span className="text-gray-400 text-xs">E-mail</span><p className="text-gray-800">{escola.email}</p></div>
          <div><span className="text-gray-400 text-xs">Telefone</span><p className="text-gray-800">{escola.telefone ?? '—'}</p></div>
          <div><span className="text-gray-400 text-xs">CNPJ</span><p className="text-gray-800">{escola.cnpj ?? '—'}</p></div>
        </div>

        {/* Endereço */}
        {(endereco.rua || endereco.cidade) && (
          <div className="text-sm">
            <span className="text-gray-400 text-xs block mb-0.5">Endereço</span>
            <p className="text-gray-800">
              {[endereco.rua, endereco.numero].filter(Boolean).join(', ')}
              {endereco.bairro && ` — ${endereco.bairro}`}
            </p>
            <p className="text-gray-600">
              {[endereco.cidade, endereco.estado].filter(Boolean).join(' / ')}
              {endereco.cep && ` — ${endereco.cep}`}
            </p>
          </div>
        )}

        {/* Turnos */}
        {escola.turnos.length > 0 && (
          <div>
            <span className="text-xs text-gray-400 uppercase tracking-wide block mb-1.5">Turnos de atendimento</span>
            <div className="space-y-1.5">
              {escola.segmentos
                .filter(seg => escola.turnos.some(t => t.segmento === seg))
                .map(seg => (
                  <div key={seg} className="flex items-start gap-2 flex-wrap">
                    <span className="text-xs text-gray-500 w-32 shrink-0 pt-0.5">{seg}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {escola.turnos.filter(t => t.segmento === seg).map(t => (
                        <span key={t.slug} className="badge badge-blue">
                          {turnoLabel(t.slug)} · {t.hora_inicio}–{t.hora_fim}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Redes */}
        <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
          {escola.instagram_url && (
            <div>
              <span className="text-gray-400 text-xs">Instagram</span>
              <a href={escola.instagram_url} target="_blank" rel="noopener noreferrer" className="text-elos-600 hover:text-elos-400 block truncate">
                {escola.instagram_url}
              </a>
            </div>
          )}
          {escola.site_url && (
            <div>
              <span className="text-gray-400 text-xs">Site</span>
              <a href={escola.site_url} target="_blank" rel="noopener noreferrer" className="text-elos-600 hover:text-elos-400 block truncate">
                {escola.site_url}
              </a>
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={() => setEditing(true)} className="btn-secondary btn-sm">
            <i className="ti ti-pencil text-sm" />
            Editar dados
          </button>
        </div>
      </div>
    )
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-5">
      {/* Segmentos */}
      <div>
        <label className="label">Segmentos de atuação</label>
        <div className="grid grid-cols-2 gap-2 mt-1">
          {SEGMENTOS_EDUCACIONAIS.map(seg => (
            <label
              key={seg}
              className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-gray-200 hover:border-elos-200 hover:bg-elos-50 cursor-pointer transition-colors has-[:checked]:border-elos-400 has-[:checked]:bg-elos-50"
            >
              <input
                type="checkbox"
                name="segmentos"
                value={seg}
                checked={segmentosAtivos.has(seg)}
                onChange={() => toggleSegmento(seg)}
                className="accent-elos-400"
              />
              <span className="text-sm text-gray-700">{seg}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Dados básicos */}
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label htmlFor="escola-nome" className="label">Nome da escola *</label>
          <input id="escola-nome" name="nome" type="text" className="input" defaultValue={escola.nome} required />
        </div>
        <div>
          <label htmlFor="escola-email" className="label">E-mail *</label>
          <input id="escola-email" name="email" type="email" className="input" defaultValue={escola.email} required />
        </div>
        <div>
          <label htmlFor="escola-telefone" className="label">Telefone</label>
          <input
            id="escola-telefone" name="telefone" type="tel" className="input"
            defaultValue={escola.telefone ?? ''}
            onChange={e => { e.target.value = maskTelefone(e.target.value) }}
          />
        </div>
        <div className="col-span-2">
          <label htmlFor="escola-cnpj" className="label">CNPJ</label>
          <input
            id="escola-cnpj" name="cnpj" type="text" className="input" placeholder="00.000.000/0001-00"
            defaultValue={escola.cnpj ?? ''}
            onChange={e => { e.target.value = maskCnpj(e.target.value) }}
          />
        </div>
      </div>

      {/* Logo */}
      <div>
        <label htmlFor="escola-logo" className="label">Logo da escola</label>
        <div className="flex items-center gap-3">
          {escola.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={escola.logo_url} alt="" className="w-12 h-12 rounded-xl object-cover border border-gray-100" />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-elos-50 flex items-center justify-center shrink-0">
              <i className="ti ti-school text-xl text-elos-400" />
            </div>
          )}
          <input
            id="escola-logo" name="logo" type="file" accept="image/jpeg,image/png,image/webp"
            className="input pt-1.5 text-sm text-gray-500"
          />
        </div>
      </div>

      {/* Endereço */}
      <div>
        <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">Endereço</p>
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label htmlFor="escola-rua" className="label">Rua / Avenida</label>
            <input id="escola-rua" name="rua" type="text" className="input" defaultValue={endereco.rua ?? ''} />
          </div>
          <div>
            <label htmlFor="escola-numero" className="label">Número</label>
            <input id="escola-numero" name="numero" type="text" className="input" defaultValue={endereco.numero ?? ''} />
          </div>
          <div>
            <label htmlFor="escola-bairro" className="label">Bairro</label>
            <input id="escola-bairro" name="bairro" type="text" className="input" defaultValue={endereco.bairro ?? ''} />
          </div>
          <div>
            <label htmlFor="escola-cidade" className="label">Cidade</label>
            <input id="escola-cidade" name="cidade" type="text" className="input" defaultValue={endereco.cidade ?? ''} />
          </div>
          <div>
            <label htmlFor="escola-estado" className="label">Estado</label>
            <input id="escola-estado" name="estado" type="text" className="input" placeholder="SP" maxLength={2} defaultValue={endereco.estado ?? ''} />
          </div>
          <div>
            <label htmlFor="escola-cep" className="label">CEP</label>
            <input
              id="escola-cep" name="cep" type="text" className="input" placeholder="00000-000"
              defaultValue={endereco.cep ?? ''}
              onChange={e => { e.target.value = maskCep(e.target.value) }}
            />
          </div>
        </div>
      </div>

      {/* Turnos de atendimento — configurados por segmento */}
      <div>
        <label className="label">Turnos de atendimento</label>
        {segmentosAtivos.size === 0 ? (
          <p className="text-xs text-gray-400 italic mt-1">Selecione ao menos um segmento acima para configurar os turnos.</p>
        ) : (
          <div className="space-y-4 mt-1">
            {SEGMENTOS_EDUCACIONAIS.filter(seg => segmentosAtivos.has(seg)).map(seg => (
              <div key={seg}>
                <p className="text-xs text-gray-500 mb-1.5">{seg}</p>
                <div className="flex flex-wrap gap-2">
                  {TURNOS_ESCOLA_CONFIG.map(t => {
                    const chave = `${SEGMENTOS_EDUCACIONAIS.indexOf(seg)}__${t.slug}`
                    const ativo = turnosAtivos.has(chave)
                    const atual = escola.turnos.find(et => et.segmento === seg && et.slug === t.slug)
                    return (
                      <div
                        key={chave}
                        className="flex flex-col gap-2 px-3 py-2.5 rounded-lg border border-gray-200 has-[:checked]:border-elos-400 has-[:checked]:bg-elos-50 transition-colors"
                      >
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            name={`turno_ativo_${chave}`}
                            checked={ativo}
                            onChange={() => toggleTurno(chave)}
                            className="accent-elos-400"
                          />
                          <span className="text-sm text-gray-700">{t.label}</span>
                        </label>
                        {ativo && (
                          <div className="flex items-center gap-2">
                            <input
                              type="time" name={`turno_inicio_${chave}`} className="input py-1.5 text-sm"
                              defaultValue={atual?.hora_inicio ?? ''} required
                            />
                            <span className="text-gray-400 text-sm">até</span>
                            <input
                              type="time" name={`turno_fim_${chave}`} className="input py-1.5 text-sm"
                              defaultValue={atual?.hora_fim ?? ''} required
                            />
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Presença digital */}
      <div>
        <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">Presença digital</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="escola-instagram" className="label">Instagram</label>
            <input id="escola-instagram" name="instagram_url" type="url" className="input" placeholder="https://instagram.com/..." defaultValue={escola.instagram_url ?? ''} />
          </div>
          <div>
            <label htmlFor="escola-site" className="label">Site</label>
            <input id="escola-site" name="site_url" type="url" className="input" placeholder="https://..." defaultValue={escola.site_url ?? ''} />
          </div>
        </div>
      </div>

      {erro && <p className="text-sm text-red-500">{erro}</p>}
      <div className="flex gap-3 justify-end">
        <button type="button" onClick={() => setEditing(false)} className="btn-ghost btn-sm">Cancelar</button>
        <button type="submit" disabled={pending} className="btn-primary btn-sm">
          {pending ? 'Salvando…' : 'Salvar'}
        </button>
      </div>
    </form>
  )
}

// ── Linha de documento ────────────────────────────────────────────────────────

function DocumentoRow({
  doc,
  onBaixar,
  onExcluir,
}: {
  doc: Documento
  onBaixar: () => void
  onExcluir: () => void
}) {
  const [confirmDelete, setConfirmDelete] = useState(false)

  const TIPO_BADGE: Record<string, string> = {
    PDF:  'badge badge-coral',
    DOC:  'badge badge-blue',
    DOCX: 'badge badge-blue',
    XLS:  'badge badge-green',
    XLSX: 'badge badge-green',
    PNG:  'badge badge-purple',
    JPG:  'badge badge-purple',
    JPEG: 'badge badge-purple',
  }

  return (
    <div className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50 group border-b border-gray-50 last:border-0">
      <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center shrink-0 mt-0.5">
        <i className="ti ti-file-text text-sm text-gray-400" />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm text-gray-800">{doc.nome}</p>
          {doc.tipo_arquivo && (
            <span className={TIPO_BADGE[doc.tipo_arquivo] ?? 'badge badge-gray'}>
              {doc.tipo_arquivo}
            </span>
          )}
          <span className={doc.interno ? 'badge badge-amber' : 'badge badge-blue'}>
            {doc.interno ? 'Interno' : 'Público'}
          </span>
        </div>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          {doc.tamanho_bytes && (
            <span className="text-xs text-gray-400">{formatBytes(doc.tamanho_bytes)}</span>
          )}
          {!doc.interno && doc.segmentos.length > 0 && (
            <div className="flex gap-1 flex-wrap">
              {doc.segmentos.map(s => (
                <span key={s} className="badge badge-gray text-xs">{s}</span>
              ))}
            </div>
          )}
          {!doc.interno && doc.segmentos.length === 0 && (
            <span className="text-xs text-gray-400 italic">Todos os segmentos</span>
          )}
        </div>
      </div>

      {confirmDelete ? (
        <div className="flex items-center gap-2 shrink-0 pt-1">
          <span className="text-xs text-gray-500">Excluir?</span>
          <button type="button" onClick={() => { setConfirmDelete(false); onExcluir() }} className="text-xs text-red-500 hover:text-red-700 font-medium">Sim</button>
          <button type="button" onClick={() => setConfirmDelete(false)} className="text-xs text-gray-400 hover:text-gray-600">Não</button>
        </div>
      ) : (
        <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 pt-0.5">
          <button
            type="button" title="Baixar" onClick={onBaixar}
            className="p-1.5 text-gray-400 hover:text-elos-600 rounded transition-colors"
          >
            <i className="ti ti-download text-sm" />
          </button>
          <button
            type="button" title="Excluir" onClick={() => setConfirmDelete(true)}
            className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors"
          >
            <i className="ti ti-trash text-sm" />
          </button>
        </div>
      )}
    </div>
  )
}

// ── Formulário de novo documento ──────────────────────────────────────────────

function NovoDocumentoForm({
  segmentosEscola,
  isPending,
}: {
  segmentosEscola: string[]
  isPending: boolean
}) {
  const [interno, setInterno] = useState(false)

  const segDisp = SEGMENTOS_EDUCACIONAIS.filter(s =>
    segmentosEscola.length === 0 || segmentosEscola.includes(s)
  )

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="doc-nome" className="label">Nome do documento *</label>
        <input id="doc-nome" name="nome" type="text" className="input" placeholder="Ex: Regimento Interno 2025" required />
      </div>

      <div>
        <label htmlFor="doc-arquivo" className="label">Arquivo *</label>
        <input id="doc-arquivo" name="arquivo" type="file" className="input py-1.5" required
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg" />
        <p className="text-xs text-gray-400 mt-1">Máximo 10 MB · PDF, Word, Excel, imagens</p>
      </div>

      <div>
        <label className="flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            name="interno"
            value="true"
            checked={interno}
            onChange={e => setInterno(e.target.checked)}
            className="accent-elos-400 w-4 h-4"
          />
          <div>
            <span className="text-sm text-gray-800">Documento interno</span>
            <p className="text-xs text-gray-400">Visível apenas para funcionários da escola</p>
          </div>
        </label>
      </div>

      {!interno && segDisp.length > 0 && (
        <div>
          <label className="label">Segmentos de referência</label>
          <p className="text-xs text-gray-400 mb-2">Deixe todos desmarcados para aplicar a todos os segmentos.</p>
          <div className="grid grid-cols-2 gap-2">
            {segDisp.map(seg => (
              <label
                key={seg}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-gray-200 hover:border-elos-200 hover:bg-elos-50 cursor-pointer transition-colors has-[:checked]:border-elos-400 has-[:checked]:bg-elos-50"
              >
                <input type="checkbox" name="segmentos" value={seg} className="accent-elos-400" />
                <span className="text-sm text-gray-700">{seg}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      <button type="submit" disabled={isPending} className="btn-primary w-full">
        {isPending ? 'Enviando…' : 'Enviar documento'}
      </button>
    </div>
  )
}

// ── Seção de documentos ───────────────────────────────────────────────────────

function DocumentosSection({
  documentos: documentosIniciais,
  segmentosEscola,
}: {
  documentos: Documento[]
  segmentosEscola: string[]
}) {
  const [sheetAberto, setSheetAberto] = useState(false)
  const [erro, setErro]               = useState<string | null>(null)
  const [isPending, start]            = useTransition()

  function handleEnviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErro(null)
    const fd = new FormData(e.currentTarget)
    start(async () => {
      const r = await enviarDocumento(fd)
      if (r && 'error' in r) { setErro(r.error ?? null); return }
      setSheetAberto(false)
    })
  }

  function handleBaixar(id: string) {
    start(async () => {
      const r = await gerarLinkDownload(id)
      if (r && 'url' in r && r.url) window.open(r.url, '_blank')
      else if (r && 'error' in r) setErro(r.error ?? null)
    })
  }

  function handleExcluir(id: string) {
    start(async () => {
      const r = await excluirDocumento(id)
      if (r && 'error' in r) setErro(r.error ?? null)
    })
  }

  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Documentos</h2>
        <button
          type="button"
          onClick={() => { setErro(null); setSheetAberto(true) }}
          className="btn-secondary btn-sm"
        >
          <i className="ti ti-upload text-sm" />
          Novo documento
        </button>
      </div>

      {erro && <p className="text-sm text-red-500 bg-red-50 rounded-lg px-4 py-2 mb-3">{erro}</p>}

      <div className="card overflow-hidden">
        {documentosIniciais.length === 0 ? (
          <div className="py-10 text-center">
            <i className="ti ti-file-off text-3xl text-gray-200 block mb-2" />
            <p className="text-sm text-gray-400">Nenhum documento anexado ainda.</p>
          </div>
        ) : documentosIniciais.map(doc => (
          <DocumentoRow
            key={doc.id}
            doc={doc}
            onBaixar={() => handleBaixar(doc.id)}
            onExcluir={() => handleExcluir(doc.id)}
          />
        ))}
      </div>

      {sheetAberto && (
        <Sheet
          title="Novo documento"
          subtitle="Envie um arquivo para a escola"
          icon="ti-file-upload"
          onClose={() => setSheetAberto(false)}
        >
          <form onSubmit={handleEnviar}>
            {erro && <p className="text-sm text-red-500 mb-4">{erro}</p>}
            <NovoDocumentoForm segmentosEscola={segmentosEscola} isPending={isPending} />
          </form>
        </Sheet>
      )}
    </section>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────

export function EscolaClient({
  escola,
  documentos,
}: {
  escola: Escola
  documentos: Documento[]
}) {
  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-3">Dados da escola</h2>
        <div className="card p-5">
          <EscolaForm escola={escola} />
        </div>
      </section>

      <DocumentosSection
        documentos={documentos}
        segmentosEscola={escola.segmentos}
      />
    </div>
  )
}
