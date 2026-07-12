'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { criarAluno } from '@/modules/alunos/actions'
import { maskCpf, maskTelefone } from '@/lib/masks'
import Link from 'next/link'

// Cadastro rápido: somente os dados básicos. Ao salvar, a tela de edição é
// aberta automaticamente com as demais opções (endereço, filiação, matrícula…).
export default function NovoAlunoPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setErro('')

    const fd = new FormData(e.currentTarget)
    const result = await criarAluno(fd)

    if (result?.error) {
      setErro(result.error)
      setLoading(false)
      return
    }

    router.push(`/dashboard/alunos/${result.aluno_id}`)
  }

  return (
    <div>
      <div className="page-header">
        <div className="flex items-center gap-3">
          <Link href="/dashboard/alunos" className="text-gray-400 hover:text-gray-600">
            <i className="ti ti-arrow-left text-lg" aria-hidden="true" />
          </Link>
          <div>
            <h1 className="text-xl font-medium text-gray-900">Novo aluno</h1>
            <p className="text-sm text-gray-400 mt-0.5">
              Dados básicos — o restante do cadastro abre após salvar
            </p>
          </div>
        </div>
      </div>

      <div className="page-body max-w-2xl">
        {erro && (
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-6 text-sm text-red-600">
            {erro}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="card p-6 space-y-4">
            <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide">
              Dados do aluno
            </h2>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Matrícula *</label>
                <input name="matricula" type="text" className="input" placeholder="2026001" required />
              </div>
              <div>
                <label className="label">Nome completo *</label>
                <input name="nome" type="text" className="input" placeholder="Nome do aluno" required />
              </div>
              <div>
                <label className="label">CPF</label>
                <input
                  name="cpf" type="text" className="input" placeholder="000.000.000-00"
                  onChange={e => { e.target.value = maskCpf(e.target.value) }}
                />
              </div>
              <div>
                <label className="label">Data de nascimento</label>
                <input name="data_nascimento" type="date" className="input" />
              </div>
              <div>
                <label className="label">Telefone</label>
                <input
                  name="telefone" type="tel" className="input" placeholder="(11) 99999-9999"
                  onChange={e => { e.target.value = maskTelefone(e.target.value) }}
                />
              </div>
              <div>
                <label className="label">E-mail</label>
                <input name="email" type="email" className="input" placeholder="aluno@email.com" />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <Link href="/dashboard/alunos" className="btn-secondary">
              Cancelar
            </Link>
            <button type="submit" disabled={loading} className="btn-primary">
              {loading ? 'Salvando...' : 'Salvar e continuar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
