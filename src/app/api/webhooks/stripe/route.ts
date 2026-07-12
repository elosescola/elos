import { NextRequest, NextResponse } from 'next/server'
import { processarWebhookStripe } from '@/modules/stripe/actions'

export async function POST(request: NextRequest) {
  const body = await request.text()
  const signature = request.headers.get('stripe-signature')

  if (!signature) {
    return NextResponse.json({ error: 'Sem assinatura' }, { status: 400 })
  }

  const resultado = await processarWebhookStripe(body, signature)

  if (resultado.error) {
    return NextResponse.json({ error: resultado.error }, { status: 400 })
  }

  return NextResponse.json({ ok: true })
}
