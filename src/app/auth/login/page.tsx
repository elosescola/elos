'use client'

import { useFormState, useFormStatus } from 'react-dom'
import { login } from '@/modules/auth/actions'
import Link from 'next/link'

function BotaoEntrar() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn-primary btn-lg w-full mt-2"
    >
      {pending ? 'Entrando...' : 'Entrar'}
    </button>
  )
}

export default function LoginPage() {
  const [state, action] = useFormState(login, null)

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
            <span className="text-4xl font-medium text-elos-600 tracking-tight">elos</span>
          </div>
          <p className="text-sm text-gray-400">A escola toda conectada</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-8">
          <h1 className="text-xl font-medium text-gray-900 mb-1">Entrar</h1>
          <p className="text-sm text-gray-400 mb-6">
            Use o e-mail e senha cadastrados pela escola
          </p>

          {state?.error && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4 text-sm text-red-600">
              {state.error}
            </div>
          )}

          <form action={action} className="space-y-4">
            <div>
              <label htmlFor="email" className="label">
                E-mail
              </label>
              <input
                id="email"
                name="email"
                type="email"
                className="input"
                placeholder="seu@email.com"
                required
                autoComplete="email"
              />
            </div>
            <div>
              <label htmlFor="password" className="label">
                Senha
              </label>
              <input
                id="password"
                name="password"
                type="password"
                className="input"
                placeholder="••••••••"
                required
                autoComplete="current-password"
              />
            </div>
            <BotaoEntrar />
          </form>

          <div className="mt-4 text-center">
            <Link href="/auth/esqueci-senha" className="text-sm text-elos-400 hover:underline">
              Esqueci minha senha
            </Link>
          </div>
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          Não tem conta?{' '}
          <Link href="/onboarding" className="text-elos-400 font-medium hover:underline">
            Cadastre sua escola
          </Link>
        </p>

      </div>
    </div>
  )
}
