import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(request: NextRequest) {
  try {
    // DEBUG TEMPORÁRIO
    console.log('SUPABASE_URL:', process.env.NEXT_PUBLIC_SUPABASE_URL?.slice(0, 30))
    console.log('SERVICE_KEY:', process.env.SUPABASE_SERVICE_ROLE_KEY?.slice(0, 20))

    const admin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    const body = await request.json()
    const { nomeDiretor, emailDiretor, senha, nome, email, telefone, cnpj } = body

    if (!nomeDiretor || !emailDiretor || !senha || !nome || !email) {
      return NextResponse.json(
        { error: 'Preencha todos os campos obrigatórios' },
        { status: 400 }
      )
    }

    // 1. Criar usuário
    const { data: authData, error: authErr } = await admin.auth.admin.createUser({
      email: emailDiretor,
      password: senha,
      email_confirm: true,
      user_metadata: { nome: nomeDiretor },
    })

    if (authErr || !authData.user) {
      return NextResponse.json(
        { error: authErr?.message || 'Erro ao criar usuário' },
        { status: 400 }
      )
    }

    const userId = authData.user.id

    // 2. Slug
    const slug = nome
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').trim()
      + '-' + Date.now().toString(36)

    // 3. Escola
    const { data: escola, error: escolaErr } = await admin
      .from('escolas')
      .insert({ nome, slug, email, telefone: telefone || null, cnpj: cnpj || null })
      .select()
      .single()

    if (escolaErr) {
      console.error('[escola error]', escolaErr)
      await admin.auth.admin.deleteUser(userId)
      return NextResponse.json({ error: escolaErr.message }, { status: 400 })
    }

    // 4. Perfil diretor
    const { error: perfilErr } = await admin.from('perfis').insert({
      id: userId,
      escola_id: escola.id,
      nome: nomeDiretor,
      email: emailDiretor,
      telefone: telefone || null,
      perfil: 'diretor',
    })

    if (perfilErr) {
      console.error('[perfil error]', perfilErr)
      await admin.auth.admin.deleteUser(userId)
      return NextResponse.json({ error: perfilErr.message }, { status: 400 })
    }

    // 5. Estrutura padrão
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

    return NextResponse.json({ ok: true })

  } catch (err: any) {
    console.error('[POST /api/onboarding]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}