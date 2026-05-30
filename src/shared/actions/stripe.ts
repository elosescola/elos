'use server'

import Stripe from 'stripe'
import { createClient, createAdminClient } from '@/shared/supabase/server'
import { revalidatePath } from 'next/cache'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20',
})

// Preços dos planos (configurar no Stripe Dashboard)
const PLANOS = {
  base: process.env.STRIPE_PRICE_BASE!,
  pro: process.env.STRIPE_PRICE_PRO!,
}

// ── Criar sessão de checkout ───────────────────────────────────────────────────
export async function criarCheckout(plano: 'base' | 'pro') {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: perfil } = await admin
    .from('perfis')
    .select('escola_id')
    .eq('id', user.id)
    .single()

  if (!perfil) return { error: 'Perfil não encontrado' }

  const { data: escola } = await admin
    .from('escolas')
    .select('id, nome, email, stripe_customer_id')
    .eq('id', perfil.escola_id)
    .single()

  if (!escola) return { error: 'Escola não encontrada' }

  // Criar ou recuperar customer no Stripe
  let customerId = escola.stripe_customer_id
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: escola.email,
      name: escola.nome,
      metadata: { escola_id: escola.id },
    })
    customerId = customer.id
    await admin.from('escolas')
      .update({ stripe_customer_id: customerId })
      .eq('id', escola.id)
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    line_items: [{ price: PLANOS[plano], quantity: 1 }],
  })

  return { url: session.url }
}
