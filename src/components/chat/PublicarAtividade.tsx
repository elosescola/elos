'use client'

import { useState } from 'react'
import { publicarAtividade } from '@/modules/chat/actions'
import { CAT_COR, CAT_LABEL } from '@/modules/chat/utils'
import type { CategoriaAtividade, DestinatarioMsg } from '@/domain/types'

interface Props {
  canalId: string
  turmaId: string
  disciplinaId: string
  onClose: () => void
  onPublicado?: () => void
}

const CATEGORIAS: CategoriaAtividade[] = ['tarefa', 'prova', 'trabalho', 'material']

export function PublicarAtividade({ canalId, turmaId, disciplinaId, onClose, onPublicado }: Props) {
  const [categoria, setCategoria] = useState<CategoriaAtividade>('tarefa')
  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [dataEvento, setDataEvento] = useState('')
  const [destinatario, setDestinatario] = useState<DestinatarioMsg>('ambos')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!titulo.trim()) { setErro('Título é obrigatório'); return }
    setSalvando(true)
    setErro('')

    const res = await publicarAtividade({
      canal_id: canalId,
      turma_id: turmaId,
      disciplina_id: disciplinaId,
      categoria,
      titulo: titulo.trim(),
      descricao: descricao.trim() || undefined,
      data_evento: dataEvento || undefined,
      destinatario,
    })

    setSalvando(false)
    if (res?.error) {
      setErro(res.error)
      return
    }
    onPublicado?.()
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
          <span className="ti ti-clipboard-list text-lg text-elos-400" />
          <h3 className="flex-1 text-sm font-medium text-gray-800">Publicar atividade</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400">
            <span className="ti ti-x text-base" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-4 overflow-y-auto">

          {/* Categoria */}
          <div>
            <label className="label mb-1.5">Categoria</label>
            <div className="flex gap-2 flex-wrap">
              {CATEGORIAS.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoria(cat)}
                  className="px-3 py-1.5 rounded-full text-xs font-medium border transition-colors"
                  style={categoria === cat
                    ? { backgroundColor: CAT_COR[cat], borderColor: CAT_COR[cat], color: 'white' }
                    : { borderColor: '#E5E7EB', color: '#6B7280' }
                  }
                >
                  {CAT_LABEL[cat]}
                </button>
              ))}
            </div>
          </div>

          {/* Título */}
          <div>
            <label className="label">Título *</label>
            <input
              type="text"
              value={titulo}
              onChange={e => setTitulo(e.target.value)}
              placeholder={
                categoria === 'prova' ? 'Ex: Prova de Frações — Bimestre 2' :
                categoria === 'tarefa' ? 'Ex: Exercícios pág. 45-47' :
                categoria === 'trabalho' ? 'Ex: Trabalho em grupo sobre Biomas' :
                'Ex: Slides de revisão — Capítulo 3'
              }
              className="input w-full mt-1"
            />
          </div>

          {/* Data */}
          <div>
            <label className="label">
              {categoria === 'prova' ? 'Data da prova' : categoria === 'tarefa' ? 'Prazo de entrega' : 'Data de entrega'}
            </label>
            <input
              type="date"
              value={dataEvento}
              onChange={e => setDataEvento(e.target.value)}
              className="input w-full mt-1"
            />
          </div>

          {/* Descrição */}
          <div>
            <label className="label">Descrição / orientações</label>
            <textarea
              value={descricao}
              onChange={e => setDescricao(e.target.value)}
              placeholder="Instruções, conteúdo cobrado, o que levar…"
              rows={3}
              className="input w-full mt-1 resize-none"
            />
          </div>

          {/* Destinatário */}
          <div>
            <label className="label mb-1.5">Enviar para</label>
            <div className="flex gap-2">
              {([['ambos', 'Aluno e Responsável'], ['aluno', 'Somente Aluno'], ['responsavel', 'Somente Responsável']] as const).map(([val, label]) => (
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
                : 'Publicar'
              }
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
