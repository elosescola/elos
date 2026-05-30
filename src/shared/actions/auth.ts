'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient, createAdminClient } from '@/shared/supabase/server'

export async function login(formData: FormData) {
  const supabase = createClient()
  const data = {
    email: formData.get('email') as string,
    password: formData.get('password') as string,
  }
  const { error } = await supabase.auth.signInWithPassword(data)
  if (error) return { error: error.message }
  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function logout() {
  const supabase = createClient()
  await supabase.auth.signOut()
  redirect('/auth/login')
}

export async function criarEscola(formData: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const nomeDiretor = formData.get('nome_diretor') as string
  const emailDiretor = formData.get('email_diretor') as string
  const senha        = formData.get('senha') as string
  const nome         = formData.get('nome') as string
  const email        = formData.get('email') as string
  const telefone     = (formData.get('telefone') as string) || null
  const cnpj         = (formData.get('cnpj') as string) || null

  // 1. Criar usuário no Supabase Auth (admin — sem enviar email de confirmação)
  const { data: authData, error: authErr } = await admin.auth.admin.createUser({
    email: emailDiretor,
    password: senha,
    email_confirm: true,
    user_metadata: { nome: nomeDiretor },
  })

  if (authErr || !authData.user) {
    console.error('[criarEscola] Auth error:', authErr)
    return { error: authErr?.message || 'Erro ao criar usuário.' }
  }

  const userId = authData.user.id

  // 2. Slug único — sem caracteres especiais + sufixo de tempo
  const slug = nome
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .trim()
    .concat('-', Date.now().toString(36))
}
