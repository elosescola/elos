'use client'

import { useState, useEffect } from 'react'
import { listarCanaisParaEncaminhar, encaminharAnexo } from '@/modules/chat/actions'
import { SETOR_ICON, TIPO_CANAL_ICON } from '@/lib/constants'

type Canal = { id: string; nome: string; tipo: string; setor: string }

interface Props {
  anexoId: string
  canalAtualId: string
  onClose: () => void
  onEncaminhado?: () => void
}

export function EncaminharAnexo({ anexoId, canalAtualId, onClose, onEncaminhado }: Props) {
  const [canais, setCanais]       = useState<Canal[]>([])
  const [busca, setBusca]         = useState('')
  const [enviando, setEnviando]   = useState<string | null>(null)
  const [erro, setErro]           = useState('')
  const [sucesso, setSucesso]     = useState<string | null>(null)

  useEffect(() => {
    listarCanaisParaEncaminhar(canalAtualId).then(setCanais)
  }, [canalAtualId])

  const filtrados = canais.filter(c =>
    c.nome.toLowerCase().includes(busca.toLowerCase())
  )

  async function handleEncaminhar(canal: Canal) {
    setEnviando(canal.id)
    setErro('')
    const res = await encaminharAnexo(anexoId, canal.id)
    setEnviando(null)
    if (res?.error) { setErro(res.error); return }
    setSucesso(canal.nome)
    setTimeout(() => { onEncaminhado?.(); onClose() }, 800)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/25 backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="bg-white rounded-t-2xl md:rounded-2xl w-full max-w-sm shadow-2xl flex flex-col max-h-[70vh] animate-in slide-in-from-bottom md:zoom-in-95 duration-150">

        <div className="flex items-center gap-2 px-4 py-3.5 border-b border-gray-100 shrink-0">
          <span className="ti ti-share text-lg text-elos-400" />
          <h3 className="flex-1 text-sm font-medium text-gray-800">Encaminhar para…</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400">
            <span className="ti ti-x text-base" />
          </button>
        </div>

        <div className="px-3 pt-3 pb-2 shrink-0">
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
              {busca ? 'Nenhuma conversa encontrada.' : 'Nenhuma conversa disponível.'}
            </p>
          )}
          {filtrados.map(canal => {
            const icon = SETOR_ICON[canal.setor] ?? TIPO_CANAL_ICON[canal.tipo] ?? 'ti-message-circle'
            const loading = enviando === canal.id
            const done    = sucesso === canal.nome
            return (
              <button
                key={canal.id}
                onClick={() => handleEncaminhar(canal)}
                disabled={!!enviando || !!sucesso}
                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors disabled:opacity-50 text-left"
              >
                <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 shrink-0">
                  <span className={`${icon} text-base`} />
                </div>
                <span className="flex-1 text-xs text-gray-700 truncate">{canal.nome}</span>
                {loading && <span className="ti ti-loader-2 animate-spin text-sm text-elos-400 shrink-0" />}
                {done    && <span className="ti ti-check text-sm text-elos-400 shrink-0" />}
              </button>
            )
          })}
        </div>

        {erro && (
          <p className="px-4 py-2 text-xs text-[#F0997B] border-t border-gray-100 shrink-0">{erro}</p>
        )}
      </div>
    </div>
  )
}
