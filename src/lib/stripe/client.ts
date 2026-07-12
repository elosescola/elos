import Stripe from 'stripe'

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20',
})

export const PLANOS = {
  base: process.env.STRIPE_PRICE_BASE!,
  pro: process.env.STRIPE_PRICE_PRO!,
} as const

export type PlanoKey = keyof typeof PLANOS
