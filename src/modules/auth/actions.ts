'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { gerarSlugEscola } from '@/lib/utils'
import { validarCnpj } from '@/lib/masks'
import { criarSetoresPadrao } from '@/modules/setores/actions'
import { PERFIL_PARA_SETOR } from '@/lib/constants'

// Traduz o erro cru do Supabase Auth quando o e-mail já tem conta.
function mensagemErroAuth(err: { code?: string; message?: string } | null | undefined): string {
  const msg = err?.message ?? ''
  if (err?.code === 'email_exists' || /already (been )?registered/i.test(msg)) {
    return 'Este e-mail já possui uma conta no elos. Faça login ou utilize um e-mail diferente para cadastrar esta escola.'
  }
  return msg || 'Erro ao criar usuário.'
}

export async function login(_prev: unknown, formData: FormData) {
  const supabase = createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email:    formData.get('email') as string,
    password: formData.get('password') as string,
  })
  if (error) return { error: 'E-mail ou senha incorretos.' }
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

  if (cnpj && !validarCnpj(cnpj)) {
    return { error: 'CNPJ inválido.' }
  }

  // 1. Criar usuário no Supabase Auth (admin — sem enviar email de confirmação)
  const { data: authData, error: authErr } = await admin.auth.admin.createUser({
    email: emailDiretor,
    password: senha,
    email_confirm: true,
    user_metadata: { nome: nomeDiretor },
  })

  if (authErr || !authData.user) {
    console.error('[criarEscola] Auth error:', authErr)
    return { error: mensagemErroAuth(authErr) }
  }

  const userId = authData.user.id

  // 2. Slug único — sem caracteres especiais + sufixo de tempo
  const slug = gerarSlugEscola(nome)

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
    auth_user_id: userId,
    escola_id: escola.id,
    nome: nomeDiretor,
    email: emailDiretor,
    telefone,
    perfil: 'diretor',
    status_registro: 'habilitado',
  })

  if (perfilErr) {
    console.error('[criarEscola] Perfil error:', perfilErr)
    await admin.auth.admin.deleteUser(userId)
    return { error: perfilErr.message }
  }

  // 5. Estrutura pedagógica padrão (disciplinas + ano letivo)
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

  // 6. Setores padrão (Direção, Secretaria, Coordenação) + canais grupo
  await criarSetoresPadrao(escola.id, userId)

  // 7. Login automático — sem redirecionar para confirmação de email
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

  const token          = formData.get('token') as string
  const senha          = formData.get('senha') as string
  const senhaConf      = formData.get('senha_confirmacao') as string
  const nome           = formData.get('nome') as string
  const telefone       = (formData.get('telefone') as string) || null
  const cpf            = (formData.get('cpf') as string) || null
  const dataNascimento = (formData.get('data_nascimento') as string) || null

  // Erros redirecionam de volta ao convite com ?erro= na URL (padrão Server Component form action)
  function erroConvite(msg: string): never {
    redirect(`/convite/${token}?erro=${encodeURIComponent(msg)}`)
  }

  if (senha !== senhaConf) erroConvite('As senhas não coincidem.')

  // 1. Validar convite — token único, status pendente, dentro do prazo
  const { data: convite, error: conviteErr } = await admin
    .from('convites')
    .select('*, escola:escolas(nome, id)')
    .eq('token', token)
    .eq('status', 'pendente')
    .gt('expira_em', new Date().toISOString())
    .single()

  if (conviteErr || !convite) erroConvite('Convite inválido ou expirado.')

  const conviteExt = convite as any

  // 2. Verificar se perfil já foi pré-criado no momento do convite
  const { data: perfilExistente } = await admin
    .from('perfis')
    .select('id, auth_user_id')
    .eq('email', convite!.email)
    .eq('escola_id', convite!.escola_id)
    .maybeSingle()

  let userId: string

  if (perfilExistente) {
    // Perfil pré-criado — apenas define a senha e atualiza os dados
    userId = perfilExistente.id

    const { error: updateAuthErr } = await admin.auth.admin.updateUserById(userId, {
      password: senha,
    })
    if (updateAuthErr) erroConvite(updateAuthErr.message || 'Erro ao definir senha.')

    await admin.from('perfis').update({
      nome,
      telefone:        telefone || conviteExt.telefone || null,
      cpf:             cpf || conviteExt.cpf || null,
      data_nascimento: dataNascimento || conviteExt.data_nascimento || null,
      ativo:           true,
      status_registro: 'habilitado',
    }).eq('id', userId)

  } else {
    // Fallback: convite criado antes da pré-criação de perfis — cria agora
    const { data: authData, error: authErr } = await admin.auth.admin.createUser({
      email: convite!.email,
      password: senha,
      email_confirm: true,
      user_metadata: { nome, perfil: convite!.perfil, escola_id: convite!.escola_id },
    })

    if (authErr || !authData.user) erroConvite(mensagemErroAuth(authErr))

    userId = authData.user!.id

    const { error: perfilErr } = await admin.from('perfis').insert({
      id:              userId,
      auth_user_id:    userId,
      escola_id:       convite!.escola_id,
      nome,
      email:           convite!.email,
      telefone:        telefone || conviteExt.telefone || null,
      cpf:             cpf || conviteExt.cpf || null,
      data_nascimento: dataNascimento || conviteExt.data_nascimento || null,
      perfil:          convite!.perfil,
      status_registro: 'habilitado',
    })

    if (perfilErr) {
      await admin.auth.admin.deleteUser(userId)
      erroConvite(perfilErr.message)
    }
  }

  // 4. Vínculos automáticos por papel
  // Nota: professor_disciplinas é criado via trigger de banco (011_disciplinas_trigger)
  // quando convites.status muda para 'aceito' no passo 5 abaixo.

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

  // 4b. Linkar perfil ao cadastro administrativo (migration 003)
  // Quando o convite foi gerado a partir do cadastro de aluno/responsável,
  // atualiza o perfil_id para conectar a conta app ao registro da escola.
  if (conviteExt.aluno_cadastro_id) {
    await admin
      .from('alunos')
      .update({ perfil_id: userId })
      .eq('id', conviteExt.aluno_cadastro_id)
  }
  if (conviteExt.responsavel_cadastro_id) {
    await admin
      .from('aluno_responsaveis')
      .update({ perfil_id: userId })
      .eq('id', conviteExt.responsavel_cadastro_id)

    // Criar vínculo no app se ainda não existir
    if (conviteExt.aluno_id) {
      await admin.from('vinculos_responsavel').upsert(
        {
          escola_id:       convite.escola_id,
          responsavel_id:  userId,
          aluno_id:        conviteExt.aluno_id,
          grau_parentesco: 'Responsável',
        },
        { onConflict: 'responsavel_id,aluno_id', ignoreDuplicates: true }
      )
    }
  }

  // 5. Marcar convite como aceito — imutável a partir daqui
  await admin.from('convites').update({
    status:    'aceito',
    aceito_por: userId,
    aceito_em: new Date().toISOString(),
  }).eq('id', convite.id)

  // 5c. Vincular ao setor — prefere setor_id explícito do convite; cai no slug por perfil
  const setor_id_convite = conviteExt.setor_id as string | null
  let setorParaVincular: { id: string; canal_id: string | null } | null = null

  if (setor_id_convite) {
    const { data } = await admin
      .from('setores')
      .select('id, canal_id')
      .eq('id', setor_id_convite)
      .maybeSingle()
    setorParaVincular = data
  } else {
    const setorSlug = PERFIL_PARA_SETOR[convite.perfil]
    if (setorSlug) {
      const { data } = await admin
        .from('setores')
        .select('id, canal_id')
        .eq('escola_id', convite.escola_id)
        .eq('slug', setorSlug)
        .eq('ativo', true)
        .maybeSingle()
      setorParaVincular = data
    }
  }

  if (setorParaVincular) {
    await admin.from('setor_membros').upsert(
      {
        setor_id:  setorParaVincular.id,
        usuario_id: userId,
        ativo:     true,
        funcao_id: conviteExt.funcao_id ?? null,
      },
      { onConflict: 'setor_id,usuario_id' }
    )
    if (setorParaVincular.canal_id) {
      await admin.from('canal_participantes').upsert(
        { canal_id: setorParaVincular.canal_id, usuario_id: userId, ativo: true },
        { onConflict: 'canal_id,usuario_id' }
      )
    }
  }

  // 6. Login automático
  await supabase.auth.signInWithPassword({
    email: convite.email,
    password: senha,
  })

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

// ── Trocar escola ativa (multi-escola) ────────────────────────────────────────
export async function selecionarEscola(formData: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const escolaId = formData.get('escola_id') as string
  if (!escolaId) return

  // Verifica que o usuário realmente pertence a essa escola
  const { data } = await admin
    .from('perfis')
    .select('escola_id')
    .eq('auth_user_id', user.id)
    .eq('escola_id', escolaId)
    .maybeSingle()

  if (!data) return

  cookies().set('escola_selecionada', escolaId, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  })

  revalidatePath('/dashboard', 'layout')
  redirect('/dashboard')
}
