'use client'

import { useState, useRef, useEffect } from 'react'
import { enviarAnexo, listarCategoriasAnexo } from '@/modules/chat/actions'
import { iconeArquivo, formatarTamanho } from '@/modules/chat/utils'
import type { DestinatarioMsg } from '@/domain/types'

type Categoria = { id: string; slug: string; nome: string; icone: string }

interface Props {
  canalId: string
  onClose: () => void
  onEnviado?: () => void
  mostrarDestinatario?: boolean
}

const MIME_ACEITOS = 'image/jpeg,image/png,image/gif,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,video/mp4,video/quicktime,video/webm'

const OPCOES_DESTINATARIO: { value: DestinatarioMsg; label: string; icon: string }[] = [
  { value: 'aluno',       label: 'Aluno',       icon: 'ti-school' },
  { value: 'responsavel', label: 'Responsável',  icon: 'ti-user' },
  { value: 'ambos',       label: 'Ambos',        icon: 'ti-users' },
]

export function EnviarAnexo({ canalId, onClose, onEnviado, mostrarDestinatario }: Props) {
  const [categorias, setCategorias]         = useState<Categoria[]>([])
  const [categoriaId, setCategoriaId]       = useState<string>('')
  const [descricao, setDescricao]           = useState('')
  const [arquivo, setArquivo]               = useState<File | null>(null)
  const [enviando, setEnviando]             = useState(false)
  const [erro, setErro]                     = useState('')
  const [destinatario, setDestinatario]     = useState<DestinatarioMsg>('ambos')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    listarCategoriasAnexo().then(setCategorias)
  }, [])

  function handleArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null
    setArquivo(f)
    setErro('')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!arquivo) { setErro('Selecione um arquivo'); return }
    setEnviando(true)
    setErro('')

    const fd = new FormData()
    fd.append('canal_id', canalId)
    fd.append('arquivo', arquivo)
    if (categoriaId) fd.append('categoria_id', categoriaId)
    if (descricao.trim()) fd.append('descricao', descricao.trim())
    if (mostrarDestinatario) fd.append('destinatario', destinatario)

    const res = await enviarAnexo(fd)
    setEnviando(false)
    if (res?.error) { setErro(res.error); return }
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
          <span className="ti ti-paperclip text-lg text-elos-400" />
          <h3 className="flex-1 text-sm font-medium text-gray-800">Enviar arquivo</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400">
            <span className="ti ti-x text-base" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-4 overflow-y-auto">

          {/* Área de seleção do arquivo */}
          {arquivo ? (
            <div className="flex items-center gap-3 p-3 rounded-xl border border-elos-400 bg-elos-50">
              <span className={`${iconeArquivo(arquivo.type, arquivo.name)} text-2xl text-elos-400 shrink-0`} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-gray-800 truncate">{arquivo.name}</p>
                <p className="text-[11px] text-gray-400">{formatarTamanho(arquivo.size)}</p>
              </div>
              <button
                type="button"
                onClick={() => { setArquivo(null); if (inputRef.current) inputRef.current.value = '' }}
                className="p-1 rounded-lg hover:bg-elos-100 text-gray-400 shrink-0"
              >
                <span className="ti ti-x text-sm" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex flex-col items-center gap-2 p-6 rounded-xl border-2 border-dashed border-gray-200 hover:border-elos-400 hover:bg-elos-50 transition-colors text-gray-400 hover:text-elos-400"
            >
              <span className="ti ti-cloud-upload text-3xl" />
              <div className="text-center">
                <p className="text-xs font-medium">Clique para selecionar</p>
                <p className="text-[11px] text-gray-300 mt-0.5">Imagens, PDF, Word, Excel, Vídeo — máx. 50 MB</p>
              </div>
            </button>
          )}
          <input
            ref={inputRef}
            type="file"
            accept={MIME_ACEITOS}
            onChange={handleArquivo}
            className="hidden"
          />

          {/* Categoria */}
          {categorias.length > 0 && (
            <div>
              <label className="label mb-1.5">Categoria</label>
              <div className="grid grid-cols-3 gap-1.5">
                {categorias.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoriaId(categoriaId === cat.id ? '' : cat.id)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs transition-colors text-left
                      ${categoriaId === cat.id
                        ? 'bg-elos-50 border-elos-400 text-elos-600'
                        : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}
                  >
                    <span className={`${cat.icone} text-base shrink-0`} />
                    <span className="truncate">{cat.nome}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Descrição */}
          <div>
            <label className="label">Descrição</label>
            <input
              type="text"
              value={descricao}
              onChange={e => setDescricao(e.target.value)}
              placeholder="Ex: Autorização de passeio — turma 3A"
              className="input w-full mt-1"
            />
          </div>

          {/* Destinatário — visível apenas em canais de aluno/turma */}
          {mostrarDestinatario && (
            <div>
              <label className="label mb-1.5">Enviar para</label>
              <div className="grid grid-cols-3 gap-1.5">
                {OPCOES_DESTINATARIO.map(op => (
                  <button
                    key={op.value}
                    type="button"
                    onClick={() => setDestinatario(op.value)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs transition-colors justify-center
                      ${destinatario === op.value
                        ? 'bg-elos-50 border-elos-400 text-elos-600'
                        : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}
                  >
                    <span className={`ti ${op.icon} text-sm shrink-0`} />
                    {op.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {erro && <p className="text-xs text-[#F0997B]">{erro}</p>}

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose} className="btn-secondary flex-1 py-2.5 text-sm">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviando || !arquivo}
              className="btn-primary flex-1 py-2.5 text-sm disabled:opacity-40"
            >
              {enviando
                ? <span className="ti ti-loader-2 animate-spin text-sm" />
                : 'Enviar'}
            </button>
          </div>

        </form>
      </div>
    </div>
  )
}
