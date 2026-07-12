'use client'

import { useRef } from 'react'
import { selecionarEscola } from '@/modules/auth/actions'

interface Props {
  escolas: { id: string; nome: string }[]
  escolaAtualId: string
}

export function EscolaSwitcher({ escolas, escolaAtualId }: Props) {
  const formRef = useRef<HTMLFormElement>(null)

  return (
    <form ref={formRef} action={selecionarEscola} className="px-3 pb-1">
      <select
        name="escola_id"
        defaultValue={escolaAtualId}
        onChange={() => formRef.current?.requestSubmit()}
        className="w-full text-xs text-gray-600 bg-elos-50 hover:bg-elos-100 rounded-lg px-2 py-1.5 border-0 cursor-pointer focus:outline-none focus:ring-1 focus:ring-elos-200 transition-colors"
        title="Trocar escola"
      >
        {escolas.map(e => (
          <option key={e.id} value={e.id}>{e.nome}</option>
        ))}
      </select>
    </form>
  )
}
