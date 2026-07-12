'use client'

import { useState, useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { SETOR_ICON, TIPO_CANAL_ICON } from '@/lib/constants'
import { previewMsg, formatHora } from '@/modules/chat/utils'
import { NovaConversa } from './NovaConversa'

type UltimaMensagem = {
  conteudo?: string
  tipo: string
  criado_em: string
  autor_tipo: string
} | null

type Canal = {
  id: string
  tipo: string
  setor: string
  nome: string
  turma?: { nome: string; serie: string }
  disciplina?: { nome: string }
  nao_lidas: number
  ultima_mensagem?: UltimaMensagem
}

interface Props {
  canais: Canal[]
  perfil: { id: string; nome: string; perfil: string } | null
  children: React.ReactNode
}

export function ChatPageLayout({ canais: inicial, perfil, children }: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const [canais, setCanais] = useState(inicial)
  const [novaConversa, setNovaConversa] = useState(false)
  const [busca, setBusca] = useState('')

  // Sync canais whenever the server re-renders the layout with a new list
  // (e.g. after criarGrupo or any server action calls revalidatePath).
  // useState(inicial) only runs on mount, so prop changes are invisible without this.
  useEffect(() => {
    setCanais(inicial)
  }, [inicial])

  const canalAtualId = pathname.match(/\/dashboard\/chat\/([^/]+)/)?.[1] ?? null

  // Keep a ref so the Realtime closure always sees the current canal without
  // causing a resubscription on every canal switch.
  const canalAtualIdRef = useRef(canalAtualId)
  useEffect(() => { canalAtualIdRef.current = canalAtualId }, [canalAtualId])

  // Realtime: update list when new messages arrive.
  // - Known canal → update ultima_mensagem + nao_lidas in place.
  // - Unknown canal (had no messages, was filtered out of inicial) → soft-refresh the
  //   layout so listarMeusCanais() re-runs and the canal appears via the useEffect above.
  // Resubscribes whenever inicial changes so the ids set stays current.
  useEffect(() => {
    const ids = new Set(inicial.map(c => c.id))
    const supabase = createClient()

    const sub = supabase
      .channel('chat-lista-global')
      .on('postgres_changes' as any,
        { event: 'INSERT', schema: 'public', table: 'mensagens' },
        (payload: any) => {
          const msg = payload.new
          const msgPreview = {
            conteudo: msg.conteudo, tipo: msg.tipo,
            criado_em: msg.criado_em, autor_tipo: msg.autor_tipo,
          }

          if (ids.has(msg.canal_id)) {
            setCanais(prev => prev.map(c => {
              if (c.id !== msg.canal_id) return c
              return {
                ...c,
                ultima_mensagem: msgPreview,
                nao_lidas: c.id === canalAtualIdRef.current ? 0 : (c.nao_lidas ?? 0) + 1,
              }
            }))
          } else {
            // First message in this canal — trigger a soft refresh so the server re-runs
            // listarMeusCanais() and the canal (now with a message) enters the sidebar.
            router.refresh()
          }
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(sub) }
  }, [inicial, router])

  // Clear unread count when user opens a canal.
  useEffect(() => {
    if (!canalAtualId) return
    setCanais(prev => prev.map(c => c.id === canalAtualId ? { ...c, nao_lidas: 0 } : c))
  }, [canalAtualId])

  const filtrados = [...canais]
    .filter(c => c.nome.toLowerCase().includes(busca.toLowerCase()))
    .sort((a, b) => {
      const ta = a.ultima_mensagem?.criado_em ?? ''
      const tb = b.ultima_mensagem?.criado_em ?? ''
      return tb.localeCompare(ta)
    })

  return (
    <div className="flex h-screen overflow-hidden">

      {/* ── Left panel: conversation list ───────────────────── */}
      <aside className={`w-72 flex-shrink-0 border-r border-gray-100 bg-white flex flex-col
        ${canalAtualId ? 'hidden md:flex' : 'flex w-full md:w-72'}`}>

        <div className="flex items-center gap-2 px-4 py-3.5 border-b border-gray-100">
          <h2 className="flex-1 text-sm font-medium text-gray-800">Mensagens</h2>
          <button
            onClick={() => setNovaConversa(true)}
            className="p-1.5 rounded-lg hover:bg-elos-50 text-gray-400 hover:text-elos-400 transition-colors"
            title="Nova conversa"
          >
            <span className="ti ti-edit text-base" />
          </button>
        </div>

        <div className="px-3 py-2 border-b border-gray-50">
          <div className="relative">
            <span className="ti ti-search absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-300 text-sm pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar conversa…"
              value={busca}
              onChange={e => setBusca(e.target.value)}
              className="input text-xs py-1.5 pl-7 w-full bg-gray-50 border-gray-100"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-gray-50">
          {filtrados.length === 0 && (
            <p className="p-6 text-center text-xs text-gray-300">
              {busca ? 'Nenhuma conversa encontrada.' : 'Nenhuma conversa ainda.'}
            </p>
          )}
          {filtrados.map(canal => {
            const ativo = canal.id === canalAtualId
            const icon = SETOR_ICON[canal.setor] ?? TIPO_CANAL_ICON[canal.tipo] ?? 'ti-message-circle'
            const subTítulo = canal.tipo === 'transmissao' && canal.disciplina
              ? `${canal.disciplina.nome}${canal.turma ? ` · ${canal.turma.serie} ${canal.turma.nome}` : ''}`
              : previewMsg(canal.ultima_mensagem ?? null)

            return (
              <Link
                key={canal.id}
                href={`/dashboard/chat/${canal.id}`}
                className={`flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors
                  ${ativo ? 'bg-elos-50 border-l-[3px] border-l-elos-400 pl-[13px]' : ''}`}
              >
                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm shrink-0
                  ${ativo ? 'bg-elos-100 text-elos-600' : 'bg-gray-100 text-gray-400'}`}>
                  <span className={`${icon} text-lg`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-xs truncate ${ativo ? 'font-medium text-elos-600' : 'text-gray-700'}`}>
                      {canal.nome}
                    </span>
                    {canal.ultima_mensagem && (
                      <span className="text-[10px] text-gray-300 shrink-0">
                        {formatHora(canal.ultima_mensagem.criado_em)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1 mt-0.5">
                    <span className="text-[11px] text-gray-400 truncate">{subTítulo}</span>
                    {(canal.nao_lidas ?? 0) > 0 && (
                      <span className="shrink-0 min-w-[18px] h-[18px] rounded-full bg-elos-400 text-white text-[10px] font-medium flex items-center justify-center px-1 leading-none">
                        {canal.nao_lidas}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      </aside>

      {/* ── Right panel: message thread ──────────────────────── */}
      <div className={`flex-1 flex flex-col overflow-hidden
        ${canalAtualId ? 'flex' : 'hidden md:flex'}`}>
        {children}
      </div>

      {novaConversa && (
        <NovaConversa
          perfilAtual={perfil}
          onClose={() => setNovaConversa(false)}
          onCanalAberto={id => { setNovaConversa(false); router.push(`/dashboard/chat/${id}`) }}
        />
      )}
    </div>
  )
}
