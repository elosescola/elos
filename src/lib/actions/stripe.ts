'use server'

import Stripe from 'stripe'
import { createClient, createAdminClient } from '@/lib/supabase/server'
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
    success_url: `${appUrl}/dashboard/assinatura?sucesso=true`,
    cancel_url: `${appUrl}/dashboard/assinatura`,
    metadata: { escola_id: escola.id, plano },
    subscription_data: {
      metadata: { escola_id: escola.id, plano },
    },
  })

  return { url: session.url }
}

// ── Criar portal de faturamento ───────────────────────────────────────────────
export async function criarPortalFaturamento() {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: perfil } = await admin
    .from('perfis').select('escola_id').eq('id', user.id).single()

  const { data: escola } = await admin
    .from('escolas').select('stripe_customer_id').eq('id', perfil!.escola_id).single()

  if (!escola?.stripe_customer_id) return { error: 'Sem assinatura ativa' }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

  const session = await stripe.billingPortal.sessions.create({
    customer: escola.stripe_customer_id,
    return_url: `${appUrl}/dashboard/assinatura`,
  })

  return { url: session.url }
}

// ── Processar webhook do Stripe ────────────────────────────────────────────────
export async function processarWebhookStripe(body: string, signature: string) {
  const admin = createAdminClient()

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(
      body, signature, process.env.STRIPE_WEBHOOK_SECRET!
    )
  } catch {
    return { error: 'Webhook inválido' }
  }

  // Idempotência: verificar se já processamos este evento
  const { data: existente } = await admin
    .from('stripe_eventos')
    .select('id')
    .eq('evento_id', event.id)
    .single()

  if (existente) return { ok: true, duplicado: true }

  // Salvar evento
  await admin.from('stripe_eventos').insert({
    evento_id: event.id,
    tipo: event.type,
    payload: event as any,
  })

  const escolaId = (event.data.object as any).metadata?.escola_id

  switch (event.type) {
    case 'customer.subscription.created':
    case 'customer.subscription.updated': {
      const sub = event.data.object as Stripe.Subscription
      const plano = sub.metadata.plano as 'base' | 'pro'
      const ativa = sub.status === 'active' || sub.status === 'trialing'

      if (escolaId) {
        await admin.from('escolas').update({
          stripe_subscription_id: sub.id,
          plano: plano || 'base',
          status_assinatura: ativa ? 'ativa' : sub.status === 'past_due' ? 'inadimplente' : 'cancelada',
        }).eq('id', escolaId)
      }
      break
    }

    case 'customer.subscription.deleted': {
      if (escolaId) {
        await admin.from('escolas').update({
          status_assinatura: 'cancelada',
          plano: 'trial',
        }).eq('id', escolaId)
      }
      break
    }

    case 'invoice.payment_failed': {
      if (escolaId) {
        await admin.from('escolas').update({
          status_assinatura: 'inadimplente',
        }).eq('id', escolaId)
      }
      break
    }
  }

  // Marcar como processado
  await admin.from('stripe_eventos')
    .update({ processado: true })
    .eq('evento_id', event.id)

  return { ok: true }
}
