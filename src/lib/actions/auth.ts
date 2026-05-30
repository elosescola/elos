'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient, createAdminClient } from '@/lib/supabase/server'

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

  // 3. Criar escola
  const { data: escola, error: escolaErr } = await admin
    .from('escolas')
    .insert({ nome, slug, email, telefone, cnpj })
    .select()
    .single()

  if (escolaErr) {
    console.error('[criarEscola] Escola error:', escolaErr)
    await admin.auth.admin.deleteUser(userId) // rollback
    return { error: escolaErr.message }
  }

  // 4. Criar perfil de diretor
  const { error: perfilErr } = await admin.from('perfis').insert({
    id: userId,
    escola_id: escola.id,
    nome: nomeDiretor,
    email: emailDiretor,
    telefone,
    perfil: 'diretor',
  })

  if (perfilErr) {
    console.error('[criarEscola] Perfil error:', perfilErr)
    await admin.auth.admin.deleteUser(userId)
    return { error: perfilErr.message }
  }

  // 5. Estrutura pedagógica padrão (disciplinas + ano letivo)
  //    Regra de negócio: toda escola começa com disciplinas base
  const disciplinas = [
    'Matemática', 'Português', 'Ciências', 'História',
    'Geografia', 'Ed. Física', 'Inglês', 'Arte', 'Ensino Religioso',
  ]
  await admin.from('disciplinas').insert(
    disciplinas.map(n => ({ escola_id: escola.id, nome: n }))
  )
  await admin.from('anos_letivos').insert({
    escola_id: escola.id,
    ano: new Date().getFullYear(),
    ativo: true,
  })

  // 6. Login automático — sem redirecionar para confirmação de email
  const { error: loginErr } = await supabase.auth.signInWithPassword({
    email: emailDiretor,
    password: senha,
  })

  if (loginErr) {
    console.error('[criarEscola] Login error:', loginErr)
    return { error: 'Conta criada. Faça login manualmente em /auth/login' }
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function finalizarCadastro(formData: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const token     = formData.get('token') as string
  const senha     = formData.get('senha') as string
  const senhaConf = formData.get('senha_confirmacao') as string
  const nome      = formData.get('nome') as string
  const telefone  = (formData.get('telefone') as string) || null

  if (senha !== senhaConf) {
    return { error: 'As senhas não coincidem.' }
  }

  // 1. Validar convite — token único, status pendente, dentro do prazo
  const { data: convite, error: conviteErr } = await admin
    .from('convites')
    .select('*, escola:escolas(nome, id)')
    .eq('token', token)
    .eq('status', 'pendente')
    .gt('expira_em', new Date().toISOString())
    .single()

  if (conviteErr || !convite) {
    return { error: 'Convite inválido ou expirado.' }
  }

  // 2. Criar usuário no Auth
  const { data: authData, error: authErr } = await admin.auth.admin.createUser({
    email: convite.email,
    password: senha,
    email_confirm: true,
    user_metadata: { nome, perfil: convite.perfil, escola_id: convite.escola_id },
  })

  if (authErr || !authData.user) {
    return { error: authErr?.message || 'Erro ao criar usuário.' }
  }

  const userId = authData.user.id

  // 3. Criar perfil — mesma camada de domínio, sem regra duplicada
  const { error: perfilErr } = await admin.from('perfis').insert({
    id: userId,
    escola_id: convite.escola_id,
    nome,
    email: convite.email,
    telefone,
    perfil: convite.perfil,
  })

  if (perfilErr) {
    await admin.auth.admin.deleteUser(userId)
    return { error: perfilErr.message }
  }

  // 4. Vínculos automáticos por papel
  if (convite.turma_id && convite.perfil === 'aluno') {
    await admin.from('vinculos_aluno').insert({
      escola_id: convite.escola_id,
      aluno_id: userId,
      turma_id: convite.turma_id,
    })
  }

  if (convite.aluno_id && convite.perfil === 'responsavel') {
    await admin.from('vinculos_responsavel').insert({
      escola_id: convite.escola_id,
      responsavel_id: userId,
      aluno_id: convite.aluno_id,
      grau_parentesco: 'Responsável',
    })
  }

  // 5. Marcar convite como aceito — imutável a partir daqui
  await admin.from('convites').update({
    status: 'aceito',
    aceito_por: userId,
    aceito_em: new Date().toISOString(),
  }).eq('id', convite.id)

  // 6. Login automático
  await supabase.auth.signInWithPassword({
    email: convite.email,
    password: senha,
  })

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}