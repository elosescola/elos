'use client'

import { useState, useEffect, useCallback } from 'react'
import { listarDocumentosCanal } from '@/modules/chat/actions'
import { DOC_CAT_LABEL, DOC_CAT_ICON, formatHora } from '@/modules/chat/utils'
import type { CategoriaDocumento } from '@/domain/types'

type DocMsg = {
  id: string
  tipo: string
  conteudo?: string
  payload: any
  anexos: any[]
  criado_em: string
  destinatario: string
  autor?: { nome: string; avatar_url?: string; perfil: string }
}

interface Props {
  canalId: string
  onClose: () => void
}

const CATS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Todos' },
  ...Object.entries(DOC_CAT_LABEL).map(([value, label]) => ({ value, label })),
  { value: 'comunicado', label: 'Comunicado' },
  { value: 'arquivo', label: 'Arquivo' },
]

export function DocumentosCanal({ canalId, onClose }: Props) {
  const [docs, setDocs] = useState<DocMsg[]>([])
  const [carregando, setCarregando] = useState(true)
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState('')
  const [dataInicio, setDataInicio] = useState('')
  const [dataFim, setDataFim] = useState('')

  const carregar = useCallback(async () => {
    setCarregando(true)
    const res = await listarDocumentosCanal(canalId, {
      busca: busca || undefined,
      categoria: categoria || undefined,
      dataInicio: dataInicio || undefined,
      dataFim: dataFim || undefined,
    })
    setDocs(res as DocMsg[])
    setCarregando(false)
  }, [canalId, busca, categoria, dataInicio, dataFim])

  useEffect(() => { carregar() }, [carregar])

  function getDocInfo(doc: DocMsg) {
    if (doc.tipo === 'documento' && doc.payload?.documento) {
      const d = doc.payload.documento
      return {
        icon: DOC_CAT_ICON[d.categoria] ?? 'ti-file',
        label: DOC_CAT_LABEL[d.categoria] ?? d.categoria,
        titulo: d.titulo,
        obs: d.observacao,
        url: d.url,
      }
    }
    if (doc.tipo === 'comunicado' && doc.payload?.comunicado) {
      const c = doc.payload.comunicado
      return {
        icon: 'ti-speakerphone',
        label: 'Comunicado',
        titulo: c.titulo,
        obs: c.texto,
        url: undefined,
      }
    }
    return {
      icon: 'ti-paperclip',
      label: 'Arquivo',
      titulo: doc.conteudo ?? 'Arquivo',
      obs: undefined,
      url: doc.anexos?.[0]?.url,
    }
  }

  return (
    <div className="flex flex-col h-full">

      {/* Header */}
      <div className="page-header shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"
            title="Voltar"
          >
            <span className="ti ti-arrow-left text-base" />
          </button>
          <div>
            <p className="text-sm font-medium text-gray-800">Documentos</p>
            <p className="text-xs text-gray-400">Arquivos e comunicados compartilhados</p>
          </div>
        </div>
      </div>

      {/* Filtros */}
      <div className="shrink-0 px-4 py-3 bg-white border-b border-gray-100 flex flex-col gap-2">
        <div className="relative">
          <span className="ti ti-search absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-300 text-sm pointer-events-none" />
          <input
            type="text"
            placeholder="Buscar por assunto…"
            value={busca}
            onChange={e => setBusca(e.target.value)}
            className="input text-xs py-1.5 pl-7 w-full"
          />
        </div>

        <div className="flex gap-2">
          <div className="flex-1">
            <select
              value={categoria}
              onChange={e => setCategoria(e.target.value)}
              className="input text-xs py-1.5 w-full"
            >
              {CATS.map(c => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <input
            type="date"
            value={dataInicio}
            onChange={e => setDataInicio(e.target.value)}
            className="input text-xs py-1.5 w-32"
            title="Data inicial"
          />
          <input
            type="date"
            value={dataFim}
            onChange={e => setDataFim(e.target.value)}
            className="input text-xs py-1.5 w-32"
            title="Data final"
          />
        </div>
      </div>

      {/* Lista */}
      <div className="flex-1 overflow-y-auto bg-elos-fundo">
        {carregando && (
          <div className="flex items-center justify-center py-16 text-gray-300">
            <span className="ti ti-loader-2 animate-spin text-2xl" />
          </div>
        )}

        {!carregando && docs.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-gray-300 gap-2">
            <span className="ti ti-files text-4xl" />
            <p className="text-sm">Nenhum documento encontrado.</p>
          </div>
        )}

        {!carregando && docs.length > 0 && (
          <ul className="divide-y divide-gray-100">
            {docs.map(doc => {
              const info = getDocInfo(doc)
              return (
                <li key={doc.id} className="flex items-start gap-3 px-4 py-3.5 bg-white hover:bg-gray-50 transition-colors">
                  <div className="w-9 h-9 rounded-xl bg-elos-50 flex items-center justify-center text-elos-400 shrink-0 mt-0.5">
                    <span className={`${info.icon} text-base`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 justify-between">
                      <span className="text-[10px] font-medium text-elos-400 uppercase tracking-wide">{info.label}</span>
                      <span className="text-[10px] text-gray-300 shrink-0">{formatHora(doc.criado_em)}</span>
                    </div>
                    <p className="text-xs font-medium text-gray-800 mt-0.5 leading-snug">{info.titulo}</p>
                    {info.obs && (
                      <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed line-clamp-2">{info.obs}</p>
                    )}
                    <div className="flex items-center gap-3 mt-1.5">
                      {doc.autor && (
                        <span className="text-[10px] text-gray-400">{doc.autor.nome}</span>
                      )}
                      {info.url && (
                        <a
                          href={info.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-[10px] text-elos-400 hover:text-elos-600 transition-colors"
                        >
                          <span className="ti ti-external-link text-xs" />
                          Abrir
                        </a>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
