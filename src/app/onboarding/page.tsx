'use client'

import { useState } from 'react'
import { criarEscola } from '@/modules/auth/actions'
import { maskTelefone, maskCnpj } from '@/lib/masks'

export default function OnboardingPage() {
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setErro('')

    const result = await criarEscola(new FormData(e.currentTarget))
    if (result?.error) {
      setErro(result.error)
      setLoading(false)
    }
    // Sucesso: criarEscola() faz redirect('/dashboard') no servidor
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-lg">

        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-2">
            <svg width="44" height="44" viewBox="0 0 52 52" fill="none">
              <circle cx="16" cy="26" r="9" stroke="#0F6E56" strokeWidth="3.5" fill="none"/>
              <circle cx="26" cy="26" r="9" stroke="#1D9E75" strokeWidth="3.5" fill="none"/>
              <circle cx="36" cy="26" r="9" stroke="#5DCAA5" strokeWidth="3.5" fill="none"/>
            </svg>
            <span className="text-4xl font-medium text-elos-600 tracking-tight">elos</span>
          </div>
          <p className="text-sm text-gray-400">A escola toda conectada</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-8">
          <h1 className="text-xl font-medium text-gray-900 mb-1">Cadastre sua escola</h1>
          <p className="text-sm text-gray-400 mb-6">30 dias grátis · sem cartão de crédito</p>

          {erro && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4 text-sm text-red-600">
              {erro}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="pb-4 border-b border-gray-100">
              <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">Seus dados</p>
              <div className="space-y-3">
                <div>
                  <label htmlFor="nome_diretor" className="block text-sm font-medium text-gray-700 mb-1.5">Nome completo *</label>
                  <input id="nome_diretor" name="nome_diretor" type="text" className="input" placeholder="Seu nome" required />
                </div>
                <div>
                  <label htmlFor="email_diretor" className="block text-sm font-medium text-gray-700 mb-1.5">E-mail *</label>
                  <input id="email_diretor" name="email_diretor" type="email" className="input" placeholder="seu@email.com" required />
                </div>
                <div>
                  <label htmlFor="senha" className="block text-sm font-medium text-gray-700 mb-1.5">Senha *</label>
                  <input id="senha" name="senha" type="password" className="input" placeholder="Mínimo 8 caracteres" minLength={8} required />
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">Dados da escola</p>
              <div className="space-y-3">
                <div>
                  <label htmlFor="nome_escola" className="block text-sm font-medium text-gray-700 mb-1.5">Nome da escola *</label>
                  <input id="nome_escola" name="nome" type="text" className="input" placeholder="Colégio São Lucas" required />
                </div>
                <div>
                  <label htmlFor="email_escola" className="block text-sm font-medium text-gray-700 mb-1.5">E-mail institucional *</label>
                  <input id="email_escola" name="email" type="email" className="input" placeholder="contato@escola.com.br" required />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Telefone</label>
                    <input
                      name="telefone" type="tel" className="input" placeholder="(11) 3333-4444"
                      onChange={e => { e.target.value = maskTelefone(e.target.value) }}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">CNPJ</label>
                    <input
                      name="cnpj" type="text" className="input" placeholder="00.000.000/0001-00"
                      onChange={e => { e.target.value = maskCnpj(e.target.value) }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary btn-lg w-full mt-2">
              {loading ? 'Criando conta...' : 'Criar conta e começar'}
            </button>
          </form>

          <div className="mt-4 flex items-start gap-2 bg-elos-50 rounded-xl p-3">
            <span className="text-elos-600">🔒</span>
            <p className="text-xs text-elos-600">Seus dados são protegidos pela LGPD. Não compartilhamos com terceiros.</p>
          </div>
        </div>

        <p className="text-center text-xs text-gray-400 mt-4">
          Já tem conta?{' '}
          <a href="/auth/login" className="text-elos-400 font-medium hover:underline">Entrar</a>
        </p>
      </div>
    </div>
  )
}
