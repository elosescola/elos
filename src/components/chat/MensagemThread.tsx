'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { enviarMensagem, pesquisarMensagens, gerarUrlAnexo, buscarMensagens } from '@/modules/chat/actions'
import { iniciaisNome } from '@/lib/utils'
import { CAT_COR, CAT_LABEL, DOC_CAT_LABEL, DOC_CAT_ICON, iconeArquivo } from '@/modules/chat/utils'
import { PublicarAtividade } from './PublicarAtividade'
import { EnviarDocumento } from './EnviarDocumento'
import { DocumentosCanal } from './DocumentosCanal'
import { EnviarAnexo } from './EnviarAnexo'
import { CanalInfoPanel } from './CanalInfoPanel'

// ── Tipos locais ───────────────────────────────────────────────────────────────

type Autor = { nome: string; avatar_url?: string; perfil: string }

type Mensagem = {
  id: string
  autor_id?: string
  autor_tipo: string
  tipo: string
  conteudo?: string
  payload: any
  anexos?: any[]
  criado_em: string
  autor?: Autor
}

type Canal = {
  id: string
  nome: string
  tipo: string
  setor: string
  turma_id?: string
  disciplina_id?: string
  turma?: { nome: string; serie: string }
  disciplina?: { nome: string }
  descricao?: string
}

type Papel = 'membro' | 'admin' | 'readonly'

// ── Bolha de arquivo com download via signed URL ──────────────────────────────

function ArquivoBubble({ anexo, conteudo, isOwn, hora }: {
  anexo?: any
  conteudo?: string
  isOwn: boolean
  hora: string
}) {
  const [abrindo, setAbrindo] = useState(false)

  async function handleAbrir() {
    if (!anexo?.url) return
    setAbrindo(true)
    const url = await gerarUrlAnexo(anexo.url)
    setAbrindo(false)
    if (url) window.open(url, '_blank')
  }

  const icon = iconeArquivo(undefined, anexo?.nome)

  return (
    <div className={`max-w-xs ${isOwn ? 'ml-auto' : 'mr-auto'}`}>
      <div className={`rounded-2xl overflow-hidden border border-gray-100 bg-white shadow-sm`}>
        {/* Categoria, se disponível */}
        {anexo?.categoria_nome && (
          <div className="px-3 py-1.5 bg-elos-50 flex items-center gap-1.5">
            <span className={`${anexo.categoria_icone ?? 'ti-paperclip'} text-xs text-elos-400`} />
            <span className="text-[10px] font-medium text-elos-600 uppercase tracking-wide">
              {anexo.categoria_nome}
            </span>
          </div>
        )}
        <div className="px-3 py-2.5">
          <div className="flex items-center gap-2">
            <span className={`${icon} text-lg ${isOwn ? 'text-elos-400' : 'text-gray-400'} shrink-0`} />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-gray-800 truncate">
                {anexo?.nome ?? conteudo ?? 'Arquivo'}
              </p>
              {anexo?.descricao && (
                <p className="text-[11px] text-gray-500 mt-0.5 line-clamp-2">{anexo.descricao}</p>
              )}
            </div>
          </div>
          <button
            onClick={handleAbrir}
            disabled={abrindo || !anexo?.url}
            className="mt-2 w-full flex items-center justify-center gap-1.5 text-xs text-elos-400 hover:text-elos-600 disabled:opacity-40 transition-colors"
          >
            {abrindo
              ? <span className="ti ti-loader-2 animate-spin text-sm" />
              : <span className="ti ti-download text-sm" />}
            {abrindo ? 'Abrindo…' : 'Abrir / baixar'}
          </button>
        </div>
      </div>
      <p className={`text-[10px] text-gray-300 mt-0.5 px-1 ${isOwn ? 'text-right' : ''}`}>{hora}</p>
    </div>
  )
}

// ── Bolhas de mensagem ─────────────────────────────────────────────────────────

function MensagemBubble({ msg, isOwn }: { msg: Mensagem; isOwn: boolean }) {
  const hora = new Date(msg.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

  if (msg.tipo === 'sistema') {
    return (
      <div className="flex justify-center">
        <span className="text-[11px] text-gray-400 bg-white/80 border border-gray-100 rounded-full px-3 py-0.5">
          {msg.conteudo}
        </span>
      </div>
    )
  }

  if (msg.tipo === 'atividade' && msg.payload?.atividade) {
    const atv = msg.payload.atividade
    const cor = CAT_COR[atv.categoria] ?? '#9FE1CB'
    const label = CAT_LABEL[atv.categoria] ?? atv.categoria
    return (
      <div className={`max-w-xs ${isOwn ? 'ml-auto' : 'mr-auto'}`}>
        <div className="rounded-2xl overflow-hidden border border-gray-100 bg-white shadow-sm">
          <div className="px-3 py-1.5 text-xs font-medium text-white flex items-center gap-2" style={{ backgroundColor: cor }}>
            <span className="ti ti-clipboard-list text-sm" />
            {label}{atv.disciplina ? ` · ${atv.disciplina}` : ''}
          </div>
          <div className="px-3 py-2.5">
            <p className="text-xs font-medium text-gray-800 leading-snug">{atv.titulo}</p>
            {atv.data_evento && (
              <p className="text-[11px] text-gray-400 mt-1">
                <span className="ti ti-calendar text-xs mr-1" />
                {new Date(atv.data_evento).toLocaleDateString('pt-BR')}
              </p>
            )}
            {atv.descricao && <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">{atv.descricao}</p>}
          </div>
        </div>
        <p className={`text-[10px] text-gray-300 mt-1 ${isOwn ? 'text-right' : ''}`}>{hora}</p>
      </div>
    )
  }

  if (msg.tipo === 'comunicado' && msg.payload?.comunicado) {
    const com = msg.payload.comunicado
    return (
      <div className="max-w-sm mx-auto w-full">
        <div className="rounded-2xl border-l-4 bg-blue-50/60 border-l-[#85B7EB] px-4 py-3">
          <div className="flex items-center gap-1.5 mb-1">
            <span className="ti ti-speakerphone text-sm text-[#85B7EB]" />
            <span className="text-[11px] font-medium text-[#85B7EB] uppercase tracking-wide">Comunicado</span>
          </div>
          <p className="text-xs font-medium text-gray-800">{com.titulo}</p>
          <p className="text-xs text-gray-600 mt-1 leading-relaxed">{com.texto}</p>
        </div>
        <p className="text-[10px] text-gray-300 mt-1 text-center">{hora}</p>
      </div>
    )
  }

  if (msg.tipo === 'documento' && msg.payload?.documento) {
    const doc = msg.payload.documento
    const icon = DOC_CAT_ICON[doc.categoria] ?? 'ti-file'
    const label = DOC_CAT_LABEL[doc.categoria] ?? doc.categoria
    return (
      <div className={`max-w-sm ${isOwn ? 'ml-auto' : 'mr-auto'}`}>
        <div className="rounded-2xl overflow-hidden border border-gray-100 bg-white shadow-sm">
          <div className="px-3 py-2 bg-elos-50 flex items-center gap-2">
            <span className={`${icon} text-sm text-elos-400`} />
            <span className="text-[11px] font-medium text-elos-600 uppercase tracking-wide">{label}</span>
          </div>
          <div className="px-3 py-2.5">
            <p className="text-xs font-medium text-gray-800 leading-snug">{doc.titulo}</p>
            {doc.observacao && (
              <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">{doc.observacao}</p>
            )}
            {doc.url && (
              <a
                href={doc.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 flex items-center gap-1.5 text-xs text-elos-400 hover:text-elos-600 transition-colors"
              >
                <span className="ti ti-external-link text-sm" />
                Abrir documento
              </a>
            )}
          </div>
        </div>
        <p className={`text-[10px] text-gray-300 mt-1 ${isOwn ? 'text-right' : ''}`}>{hora}</p>
      </div>
    )
  }

  if (msg.tipo === 'arquivo') {
    return (
      <ArquivoBubble
        anexo={msg.anexos?.[0]}
        conteudo={msg.conteudo}
        isOwn={isOwn}
        hora={hora}
      />
    )
  }

  // Texto (default)
  return (
    <div className={`flex gap-2 ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}>
      {!isOwn && (
        <div className="w-7 h-7 rounded-full bg-elos-100 flex items-center justify-center text-[10px] text-elos-600 font-medium shrink-0 self-end overflow-hidden">
          {msg.autor?.avatar_url
            ? <img src={msg.autor.avatar_url} className="w-full h-full object-cover" alt="" />
            : iniciaisNome(msg.autor?.nome ?? '?')
          }
        </div>
      )}
      <div className={`flex flex-col max-w-xs ${isOwn ? 'items-end' : 'items-start'}`}>
        {!isOwn && msg.autor && (
          <span className="text-[10px] text-gray-400 mb-0.5 ml-1">{msg.autor.nome}</span>
        )}
        <div className={`rounded-2xl px-3.5 py-2 text-xs leading-relaxed break-words
          ${isOwn
            ? 'bg-elos-400 text-white rounded-br-sm'
            : 'bg-white border border-gray-100 text-gray-700 rounded-bl-sm shadow-sm'
          }`}>
          {msg.conteudo}
        </div>
        <span className="text-[10px] text-gray-300 mt-0.5 px-1">{hora}</span>
      </div>
    </div>
  )
}

// ── Thread principal ───────────────────────────────────────────────────────────

interface Props {
  canal: Canal
  mensagensIniciais: Mensagem[]
  temMaisAntigos?: boolean
  perfilId: string
  papelNoCanal?: Papel
}

export function MensagemThread({ canal, mensagensIniciais, temMaisAntigos = false, perfilId, papelNoCanal = 'membro' }: Props) {
  const router = useRouter()
  const [mensagens, setMensagens]     = useState(mensagensIniciais)
  const [texto, setTexto]             = useState('')
  const [enviando, setEnviando]       = useState(false)
  const [abaAtiva, setAbaAtiva]       = useState<'mensagens' | 'documentos'>('mensagens')
  const [modalAberto, setModalAberto] = useState<'atividade' | 'documento' | 'anexo' | null>(null)
  const [painelInfo, setPainelInfo]   = useState(false)
  const [buscaAberta, setBuscaAberta] = useState(false)
  const [buscaTexto, setBuscaTexto]   = useState('')
  const [resultados, setResultados]   = useState<Mensagem[]>([])
  const [buscando, setBuscando]       = useState(false)
  const [hasMais, setHasMais]         = useState(temMaisAntigos)
  const [carregandoAntigos, setCarregandoAntigos] = useState(false)
  const bottomRef        = useRef<HTMLDivElement>(null)
  const inputRef         = useRef<HTMLInputElement>(null)
  const buscaRef         = useRef<HTMLInputElement>(null)
  const scrollAreaRef    = useRef<HTMLDivElement>(null)
  const prevScrollHeight = useRef<number | null>(null)

  const podeEnviar    = canal.tipo !== 'transmissao' || papelNoCanal === 'admin'
  const isAdmin       = papelNoCanal === 'admin'
  const isTransmissao = canal.tipo === 'transmissao'
  const isGrupo       = canal.tipo === 'grupo'
  const temDisciplina = !!(canal.turma_id && canal.disciplina_id)

  const initialCount = useRef(mensagensIniciais.length)
  useEffect(() => {
    if (prevScrollHeight.current !== null && scrollAreaRef.current) {
      // Prepend: restaura posição de scroll para o usuário não "pular" para cima
      scrollAreaRef.current.scrollTop += scrollAreaRef.current.scrollHeight - prevScrollHeight.current
      prevScrollHeight.current = null
    } else {
      const behavior = mensagens.length > initialCount.current ? 'smooth' : 'auto'
      bottomRef.current?.scrollIntoView({ behavior })
    }
  }, [mensagens.length])

  useEffect(() => {
    const supabase = createClient()
    const sub = supabase
      .channel(`thread-${canal.id}`)
      .on('postgres_changes' as any,
        { event: 'INSERT', schema: 'public', table: 'mensagens', filter: `canal_id=eq.${canal.id}` },
        (payload: any) => {
          const nova = payload.new as Mensagem
          setMensagens(prev => prev.some(m => m.id === nova.id) ? prev : [...prev, nova])
        }
      )
      .subscribe()
    return () => { supabase.removeChannel(sub) }
  }, [canal.id])

  async function handleCarregarAntigos() {
    if (carregandoAntigos || !hasMais || mensagens.length === 0) return
    if (!scrollAreaRef.current) return

    setCarregandoAntigos(true)
    const oldest = mensagens[0].criado_em
    prevScrollHeight.current = scrollAreaRef.current.scrollHeight

    const { mensagens: antigas, temMais: temMaisAinda } = await buscarMensagens(canal.id, oldest)

    if (antigas.length > 0) {
      setMensagens(prev => [...(antigas as Mensagem[]), ...prev])
    }
    setHasMais(antigas.length > 0 ? temMaisAinda : false)
    setCarregandoAntigos(false)
  }

  // Abre caixa de busca e foca o input
  useEffect(() => {
    if (buscaAberta) {
      setTimeout(() => buscaRef.current?.focus(), 50)
    } else {
      setBuscaTexto('')
      setResultados([])
    }
  }, [buscaAberta])

  async function handleBuscar(e: React.FormEvent) {
    e.preventDefault()
    if (!buscaTexto.trim()) return
    setBuscando(true)
    const res = await pesquisarMensagens(canal.id, buscaTexto)
    setResultados(res as unknown as Mensagem[])
    setBuscando(false)
  }

  async function handleEnviar(e: React.FormEvent) {
    e.preventDefault()
    const t = texto.trim()
    if (!t || enviando || !podeEnviar) return

    setTexto('')
    setEnviando(true)
    inputRef.current?.focus()

    const optId = `opt-${Date.now()}`
    const opt: Mensagem = {
      id: optId,
      autor_id: perfilId,
      autor_tipo: 'humano',
      tipo: 'texto',
      conteudo: t,
      payload: {},
      criado_em: new Date().toISOString(),
    }
    setMensagens(prev => [...prev, opt])

    const res = await enviarMensagem({ canal_id: canal.id, tipo: 'texto', conteudo: t })

    if (res?.mensagem) {
      setMensagens(prev => prev.map(m => m.id === optId ? { ...res.mensagem, autor: undefined } : m))
    } else {
      setMensagens(prev => prev.filter(m => m.id !== optId))
    }

    setEnviando(false)
  }

  const headerSub =
    isTransmissao && canal.disciplina
      ? `${canal.disciplina.nome}${canal.turma ? ` · ${canal.turma.serie} ${canal.turma.nome}` : ''}`
      : isGrupo ? `Grupo · ${canal.nome}`
      : 'Conversa individual'

  const headerIcon =
    isTransmissao ? 'ti-speakerphone'
    : isGrupo      ? 'ti-users-group'
    : 'ti-user'

  // Modo documentos: substitui a área de mensagens
  if (abaAtiva === 'documentos') {
    return <DocumentosCanal canalId={canal.id} onClose={() => setAbaAtiva('mensagens')} />
  }

  return (
    <>
      {/* Cabeçalho */}
      <div className="page-header shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.push('/dashboard/chat')}
            className="md:hidden p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors shrink-0"
            title="Voltar"
          >
            <span className="ti ti-arrow-left text-base" />
          </button>

          {/* Nome clicável → abre painel de info */}
          <button
            onClick={() => setPainelInfo(true)}
            className="flex items-center gap-2 flex-1 min-w-0 hover:opacity-80 transition-opacity text-left"
          >
            <div className="w-9 h-9 rounded-full bg-elos-100 flex items-center justify-center text-elos-600 shrink-0">
              <span className={`${headerIcon} text-lg`} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-800 leading-tight truncate">{canal.nome}</p>
              <p className="text-xs text-gray-400 leading-tight">{headerSub}</p>
            </div>
          </button>

          {/* Busca de mensagens */}
          <button
            onClick={() => setBuscaAberta(v => !v)}
            className={`p-1.5 rounded-lg transition-colors
              ${buscaAberta
                ? 'bg-elos-50 text-elos-400'
                : 'hover:bg-gray-100 text-gray-400 hover:text-elos-400'}`}
            title="Pesquisar mensagens"
          >
            <span className="ti ti-search text-base" />
          </button>

        </div>

        {/* Barra de busca de mensagens */}
        {buscaAberta && (
          <form onSubmit={handleBuscar} className="flex items-center gap-2 mt-2">
            <div className="relative flex-1">
              <span className="ti ti-search absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-300 text-sm pointer-events-none" />
              <input
                ref={buscaRef}
                type="text"
                value={buscaTexto}
                onChange={e => setBuscaTexto(e.target.value)}
                placeholder="Pesquisar mensagens…"
                className="input text-xs py-1.5 pl-7 w-full bg-gray-50 border-gray-100"
              />
            </div>
            <button type="submit" className="btn-primary px-3 py-1.5 text-xs" disabled={buscando}>
              {buscando
                ? <span className="ti ti-loader-2 animate-spin text-sm" />
                : 'Buscar'}
            </button>
            <button
              type="button"
              onClick={() => setBuscaAberta(false)}
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400"
            >
              <span className="ti ti-x text-sm" />
            </button>
          </form>
        )}
      </div>

      {/* Resultados de busca — overlay sobre as mensagens */}
      {buscaAberta && (buscaTexto || resultados.length > 0) ? (
        <div className="flex-1 overflow-y-auto bg-elos-fundo p-4">
          {resultados.length === 0 && !buscando && buscaTexto && (
            <p className="text-center text-xs text-gray-300 mt-8">Nenhuma mensagem encontrada.</p>
          )}
          {resultados.map(msg => (
            <div key={msg.id} className="mb-3">
              <MensagemBubble msg={msg} isOwn={msg.autor_id === perfilId} />
            </div>
          ))}
        </div>
      ) : (
        /* Área de mensagens normal */
        <div ref={scrollAreaRef} className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 bg-elos-fundo">
          {/* Botão de carregar mensagens anteriores */}
          {hasMais && (
            <div className="flex justify-center pb-1">
              <button
                onClick={handleCarregarAntigos}
                disabled={carregandoAntigos}
                className="flex items-center gap-1.5 text-xs text-elos-400 hover:text-elos-600 disabled:opacity-40 transition-colors py-1 px-3 rounded-full bg-white border border-elos-100 shadow-sm"
              >
                <span className={`ti ${carregandoAntigos ? 'ti-loader-2 animate-spin' : 'ti-chevrons-up'} text-sm`} />
                {carregandoAntigos ? 'Carregando…' : 'Carregar mensagens anteriores'}
              </button>
            </div>
          )}

          {isTransmissao && !isAdmin && (
            <div className="flex justify-center">
              <span className="text-[11px] text-gray-400 bg-white border border-gray-100 rounded-full px-3 py-1">
                <span className="ti ti-speakerphone text-xs mr-1" />
                Somente {canal.setor === 'professor' ? 'o professor' : 'o setor'} pode enviar mensagens aqui.
              </span>
            </div>
          )}
          {mensagens.length === 0 && (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-sm text-gray-300">Nenhuma mensagem ainda.</p>
            </div>
          )}
          {mensagens.map(msg => (
            <MensagemBubble key={msg.id} msg={msg} isOwn={msg.autor_id === perfilId} />
          ))}
          <div ref={bottomRef} />
        </div>
      )}

      {/* Input / barra de ação */}
      {podeEnviar && !buscaAberta && (
        <div className="shrink-0 bg-white border-t border-gray-100">
          {/* Botões de ação (admin em transmissao ou grupo) */}
          {isAdmin && (isTransmissao || isGrupo) && (
            <div className="flex gap-2 px-4 pt-2.5 pb-1">
              {isTransmissao && temDisciplina && (
                <button
                  onClick={() => setModalAberto('atividade')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border border-gray-200 text-gray-500 hover:border-elos-400 hover:text-elos-400 transition-colors"
                >
                  <span className="ti ti-clipboard-list text-sm" />
                  Atividade
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleEnviar} className="flex items-center gap-2 px-4 py-3">
            {/* Botão de anexo */}
            <button
              type="button"
              onClick={() => setModalAberto('anexo')}
              className="p-2 rounded-xl hover:bg-elos-50 text-gray-400 hover:text-elos-400 transition-colors shrink-0"
              title="Enviar arquivo"
            >
              <span className="ti ti-paperclip text-base" />
            </button>

            <input
              ref={inputRef}
              type="text"
              value={texto}
              onChange={e => setTexto(e.target.value)}
              placeholder="Escreva uma mensagem…"
              className="input flex-1 text-sm"
              autoComplete="off"
              disabled={enviando}
            />
            <button
              type="submit"
              disabled={!texto.trim() || enviando}
              className="btn-primary px-4 py-2 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span className={`ti ${enviando ? 'ti-loader-2 animate-spin' : 'ti-send'} text-base`} />
            </button>
          </form>
        </div>
      )}

      {/* Modais */}
      {modalAberto === 'atividade' && canal.turma_id && canal.disciplina_id && (
        <PublicarAtividade
          canalId={canal.id}
          turmaId={canal.turma_id}
          disciplinaId={canal.disciplina_id}
          onClose={() => setModalAberto(null)}
        />
      )}
      {modalAberto === 'documento' && (
        <EnviarDocumento
          canalId={canal.id}
          onClose={() => setModalAberto(null)}
        />
      )}
      {modalAberto === 'anexo' && (
        <EnviarAnexo
          canalId={canal.id}
          onClose={() => setModalAberto(null)}
          mostrarDestinatario={!!(canal.turma_id || canal.setor === 'aluno')}
        />
      )}

      {/* Painel de informações do canal */}
      {painelInfo && (
        <CanalInfoPanel
          canal={canal as any}
          papelNoCanal={papelNoCanal}
          onClose={() => setPainelInfo(false)}
        />
      )}
    </>
  )
}
