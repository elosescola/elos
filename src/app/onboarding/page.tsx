'use client'

import { useState } from 'react'

export default function OnboardingPage() {
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    e.stopPropagation()
    setLoading(true)
    setErro('')

    const form = e.currentTarget
    const nomeDiretor = (form.elements.namedItem('nome_diretor') as HTMLInputElement).value
    const emailDiretor = (form.elements.namedItem('email_diretor') as HTMLInputElement).value
    const senha = (form.elements.namedItem('senha') as HTMLInputElement).value
    const nome = (form.elements.namedItem('nome') as HTMLInputElement).value
    const email = (form.elements.namedItem('email') as HTMLInputElement).value
    const telefone = (form.elements.namedItem('telefone') as HTMLInputElement).value
    const cnpj = (form.elements.namedItem('cnpj') as HTMLInputElement).value

    try {
      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nomeDiretor, emailDiretor, senha, nome, email, telefone, cnpj }),
      })

      const json = await res.json()

      if (json.error) {
        setErro(json.error)
        setLoading(false)
        return
      }

      // Login no browser
      const { createClient } = await import('@supabase/supabase-js')
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      )

      await supabase.auth.signInWithPassword({ email: emailDiretor, password: senha })
      window.location.href = '/dashboard'

    } catch (err: any) {
      setErro('Erro inesperado: ' + err.message)
      setLoading(false)
    }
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
            <span className="text-4xl font-medium text-green-700 tracking-tight">elos</span>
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
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Nome completo *</label>
                  <input name="nome_diretor" type="text" className="input" placeholder="Seu nome" required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">E-mail *</label>
                  <input name="email_diretor" type="email" className="input" placeholder="seu@email.com" required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Senha *</label>
                  <input name="senha" type="password" className="input" placeholder="Mínimo 8 caracteres" minLength={8} required />
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">Dados da escola</p>
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Nome da escola *</label>
                  <input name="nome" type="text" className="input" placeholder="Colégio São Lucas" required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">E-mail institucional *</label>
                  <input name="email" type="email" className="input" placeholder="contato@escola.com.br" required />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Telefone</label>
                    <input name="telefone" type="tel" className="input" placeholder="(11) 3333-4444" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">CNPJ</label>
                    <input name="cnpj" type="text" className="input" placeholder="00.000.000/0001-00" />
                  </div>
                </div>
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary btn-lg w-full mt-2">
              {loading ? 'Criando conta...' : 'Criar conta e começar'}
            </button>
          </form>

          <div className="mt-4 flex items-start gap-2 bg-green-50 rounded-xl p-3">
            <span className="text-green-600">🔒</span>
            <p className="text-xs text-green-700">Seus dados são protegidos pela LGPD. Não compartilhamos com terceiros.</p>
          </div>
        </div>

        <p className="text-center text-xs text-gray-400 mt-4">
          Já tem conta?{' '}
          <a href="/auth/login" className="text-green-600 font-medium hover:underline">Entrar</a>
        </p>
      </div>
    </div>
  )
}