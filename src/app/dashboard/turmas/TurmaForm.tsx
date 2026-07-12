'use client'

import { useState, useTransition, useRef } from 'react'
import { criarTurma, criarTurmasLote } from '@/modules/turmas/actions'

const SEGMENTOS = ['Educação Infantil', 'Fundamental I', 'Fundamental II', 'Ensino Médio']
const TURNOS    = ['Manhã', 'Tarde', 'Noturno', 'Integral']

export function TurmaForm({ anoAtual }: { anoAtual: number }) {
  const [lote, setLote]       = useState(false)
  const [erro, setErro]       = useState<string | null>(null)
  const [ok, setOk]           = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const formRef = useRef<HTMLFormElement>(null)

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    setOk(null)
    const fd = new FormData(formRef.current!)
    startTransition(async () => {
      const result = lote ? await criarTurmasLote(fd) : await criarTurma(fd)
      if (!result) return
      if ('error' in result && result.error) {
        setErro(result.error)
      } else {
        formRef.current?.reset()
        setLote(false)
        if ('criadas' in result) {
          setOk(`${result.criadas} turma${result.criadas !== 1 ? 's' : ''} criada${result.criadas !== 1 ? 's' : ''} com sucesso.`)
        }
      }
    })
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">

      {/* Linha principal de campos */}
      <div className={`grid grid-cols-1 gap-4 ${lote ? 'sm:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-5'}`}>

        <div>
          <label className="label">Ano letivo *</label>
          <input
            name="ano"
            type="number"
            className="input"
            placeholder="Ex: 2026"
            defaultValue={anoAtual}
            min={2020}
            max={2040}
            required
          />
        </div>

        {!lote && (
          <div>
            <label className="label">Série / Ano *</label>
            <input name="serie" type="text" className="input" placeholder="Ex: 6º ano" required />
          </div>
        )}

        {!lote && (
          <div>
            <label className="label">Identificação *</label>
            <input name="nome" type="text" className="input" placeholder="Ex: A, B, Turma 1" required />
          </div>
        )}

        <div>
          <label className="label">Segmento *</label>
          <select name="segmento" className="input" required>
            <option value="">Selecione...</option>
            {SEGMENTOS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div>
          <label className="label">Turno *</label>
          <select name="turno" className="input" required>
            <option value="">Selecione...</option>
            {TURNOS.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </div>

      {/* Checkbox de lote + feedback + botão */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={lote}
            onChange={e => { setLote(e.target.checked); setErro(null); setOk(null) }}
            className="w-4 h-4 rounded border-gray-300 text-elos-400 focus:ring-elos-400"
          />
          <span className="text-sm text-gray-600">
            Criar todas as séries do segmento (identificação A)
          </span>
        </label>

        <div className="flex items-center gap-3">
          {erro && (
            <p className="text-sm text-red-500">{erro}</p>
          )}
          {ok && !erro && (
            <p className="text-sm text-elos-400">{ok}</p>
          )}
          <button type="submit" className="btn-primary" disabled={pending}>
            <i className={`ti ${lote ? 'ti-copy-plus' : 'ti-plus'}`} aria-hidden="true" />
            {pending ? 'Aguarde...' : lote ? 'Criar em lote' : 'Criar turma'}
          </button>
        </div>
      </div>

    </form>
  )
}
