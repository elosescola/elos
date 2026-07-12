import { test, expect } from '@playwright/test'

test.describe('Página de assinatura — sem autenticação', () => {
  test('redireciona para login quando não autenticado', async ({ page }) => {
    await page.goto('/dashboard/assinatura')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })
})

test.describe('Página de assinatura — autenticado', () => {
  test.use({ storageState: 'tests/.auth/user.json' })

  test.beforeEach(async () => {
    const email = process.env.TEST_USER_EMAIL
    const senha = process.env.TEST_USER_PASSWORD
    test.skip(!email || !senha, 'TEST_USER_EMAIL / TEST_USER_PASSWORD não configurados')
  })

  test('exibe título "Assinatura"', async ({ page }) => {
    await page.goto('/dashboard/assinatura')
    await expect(page.getByRole('heading', { name: 'Assinatura' })).toBeVisible()
  })

  test('exibe o card com o plano atual', async ({ page }) => {
    await page.goto('/dashboard/assinatura')
    await expect(page.getByText('Plano atual')).toBeVisible()
  })

  test('exibe os planos Base e Pro quando não há assinatura ativa', async ({ page }) => {
    await page.goto('/dashboard/assinatura')

    const temPortal = await page.getByRole('button', { name: 'Gerenciar cobrança' }).isVisible()
    if (temPortal) {
      // Já tem assinatura — planos não aparecem, mas o card de status deve estar visível
      await expect(page.getByText('Assinatura ativa')).toBeVisible()
      return
    }

    // Sem assinatura — planos devem aparecer
    // exact: true evita strict-mode com "Assinar plano Base" / "Tudo do plano Base"
    await expect(page.getByText('Base', { exact: true })).toBeVisible()
    await expect(page.getByText('Pro', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Assinar plano Base' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Assinar plano Pro' })).toBeVisible()
  })

  test('exibe informação de preço nos planos quando não há assinatura', async ({ page }) => {
    await page.goto('/dashboard/assinatura')

    const temPortal = await page.getByRole('button', { name: 'Gerenciar cobrança' }).isVisible()
    if (temPortal) {
      test.skip()
      return
    }

    await expect(page.getByText('R$ 15')).toBeVisible()
    await expect(page.getByText('R$ 20')).toBeVisible()
    await expect(page.getByText('Pagamento seguro via Stripe')).toBeVisible()
  })

  test('banner de sucesso aparece quando ?sucesso=1 está na URL', async ({ page }) => {
    await page.goto('/dashboard/assinatura?sucesso=1')
    await expect(page.getByText('Assinatura ativada!')).toBeVisible()
  })
})
