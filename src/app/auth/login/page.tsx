'use client'

import { useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import Link from 'next/link'

export default function LoginPage() {
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setErro('')

    const form = e.currentTarget
    const email = (form.elements.namedItem('email') as HTMLInputElement).value
    const password = (form.elements.namedItem('password') as HTMLInputElement).value

    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      )

      const { error } = await supabase.auth.signInWithPassword({ email, password })

      if (error) {
        setErro('E-mail ou senha incorretos.')
        setLoading(false)
        return
      }

      window.location.href = '/dashboard'

    } catch (err: any) {
      setErro('Erro inesperado. Tente novamente.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">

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
          <h1 className="text-xl font-medium text-gray-900 mb-1">Entrar</h1>
          <p className="text-sm text-gray-400 mb-6">
            Use o e-mail e senha cadastrados pela escola
          </p>

          {erro && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4 text-sm text-red-600">
              {erro}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                E-mail
              </label>
              <input
                name="email"
                type="email"
                className="input"
                placeholder="seu@email.com"
                required
                autoComplete="email"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Senha
              </label>
              <input
                name="password"
                type="password"
                className="input"
                placeholder="••••••••"
                required
                autoComplete="current-password"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="btn-primary btn-lg w-full mt-2"
            >
              {loading ? 'Entrando...' : 'Entrar'}
            </button>
          </form>

          <div className="mt-4 text-center">
            <Link href="/auth/esqueci-senha" className="text-sm text-green-600 hover:underline">
              Esqueci minha senha
            </Link>
          </div>
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          Não tem conta?{' '}
          <Link href="/onboarding" className="text-green-600 font-medium hover:underline">
            Cadastre sua escola
          </Link>
        </p>

      </div>
    </div>
  )
}