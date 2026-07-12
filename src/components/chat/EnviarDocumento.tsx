'use client'

import { useState } from 'react'
import { enviarDocumento } from '@/modules/chat/actions'
import { DOC_CAT_LABEL, DOC_CAT_ICON } from '@/modules/chat/utils'
import type { CategoriaDocumento, DestinatarioMsg } from '@/domain/types'

interface Props {
  canalId: string
  onClose: () => void
  onEnviado?: () => void
}

const CATEGORIAS: CategoriaDocumento[] = [
  'circular', 'declaracao', 'contrato', 'relatorio',
  'cardapio', 'calendario', 'regulamento', 'outros',
]

export function EnviarDocumento({ canalId, onClose, onEnviado }: Props) {
  const [categoria, setCategoria] = useState<CategoriaDocumento>('circular')
  const [titulo, setTitulo] = useState('')
  const [observacao, setObservacao] = useState('')
  const [url, setUrl] = useState('')
  const [destinatario, setDestinatario] = useState<DestinatarioMsg>('ambos')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!titulo.trim()) { setErro('Título / assunto é obrigatório'); return }
    setSalvando(true)
    setErro('')

    const res = await enviarDocumento({
      canal_id: canalId,
      categoria,
      titulo: titulo.trim(),
      observacao: observacao.trim() || undefined,
      url: url.trim() || undefined,
      destinatario,
    })

    setSalvando(false)
    if (res?.error) {
      setErro(res.error)
      return
    }
    onEnviado?.()
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/25 backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="bg-white rounded-t-2xl md:rounded-2xl w-full max-w-md shadow-2xl flex flex-col max-h-[90vh] animate-in slide-in-from-bottom md:zoom-in-95 duration-150">

        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-3.5 border-b border-gray-100 shrink-0">
          <span className="ti ti-file-text text-lg text-elos-400" />
          <h3 className="flex-1 text-sm font-medium text-gray-800">Enviar documento</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400">
            <span className="ti ti-x text-base" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-4 overflow-y-auto">

          {/* Categoria */}
          <div>
            <label className="label mb-1.5">Tipo de documento</label>
            <div className="grid grid-cols-4 gap-1.5">
              {CATEGORIAS.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoria(cat)}
                  className={`flex flex-col items-center gap-1 p-2 rounded-xl border text-center transition-colors
                    ${categoria === cat
                      ? 'bg-elos-50 border-elos-400 text-elos-600'
                      : 'border-gray-200 text-gray-400 hover:border-gray-300'
                    }`}
                >
                  <span className={`${DOC_CAT_ICON[cat]} text-base`} />
                  <span className="text-[10px] leading-tight">{DOC_CAT_LABEL[cat]}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Título / Assunto */}
          <div>
            <label className="label">Assunto *</label>
            <input
              type="text"
              value={titulo}
              onChange={e => setTitulo(e.target.value)}
              placeholder="Ex: Calendário letivo 2026 — 2º semestre"
              className="input w-full mt-1"
            />
          </div>

          {/* Link / URL */}
          <div>
            <label className="label">Link do documento</label>
            <input
              type="url"
              value={url}
              onChange={e => setUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="input w-full mt-1"
            />
            <p className="text-[11px] text-gray-400 mt-1">
              Cole o link do Google Drive, OneDrive ou onde estiver hospedado.
            </p>
          </div>

          {/* Observação */}
          <div>
            <label className="label">Observação</label>
            <textarea
              value={observacao}
              onChange={e => setObservacao(e.target.value)}
              placeholder="Informações adicionais, prazo de resposta, orientações…"
              rows={3}
              className="input w-full mt-1 resize-none"
            />
          </div>

          {/* Destinatário */}
          <div>
            <label className="label mb-1.5">Enviar para</label>
            <div className="flex gap-2">
              {([['ambos', 'Todos'], ['aluno', 'Alunos'], ['responsavel', 'Responsáveis']] as const).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setDestinatario(val)}
                  className={`flex-1 py-1.5 rounded-lg text-xs border transition-colors
                    ${destinatario === val
                      ? 'bg-elos-50 border-elos-400 text-elos-600'
                      : 'border-gray-200 text-gray-500 hover:border-gray-300'
                    }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {erro && <p className="text-xs text-[#F0997B]">{erro}</p>}

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose} className="btn-secondary flex-1 py-2.5 text-sm">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvando || !titulo.trim()}
              className="btn-primary flex-1 py-2.5 text-sm disabled:opacity-40"
            >
              {salvando
                ? <span className="ti ti-loader-2 animate-spin text-sm" />
                : 'Enviar'
              }
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
