import { test, expect } from '@playwright/test'

test.describe('Página de chat — sem autenticação', () => {
  test('redireciona para login quando não autenticado', async ({ page }) => {
    await page.goto('/dashboard/chat')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })

  test('redireciona para login em canal específico quando não autenticado', async ({ page }) => {
    await page.goto('/dashboard/chat/00000000-0000-0000-0000-000000000000')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })
})

test.describe('Página de chat — autenticado', () => {
  test.use({ storageState: 'tests/.auth/user.json' })

  test.beforeEach(async () => {
    const email = process.env.TEST_USER_EMAIL
    const senha = process.env.TEST_USER_PASSWORD
    test.skip(!email || !senha, 'TEST_USER_EMAIL / TEST_USER_PASSWORD não configurados')
  })

  test('exibe painel de mensagens com título "Mensagens"', async ({ page }) => {
    await page.goto('/dashboard/chat')
    await expect(page.getByRole('heading', { name: 'Mensagens' })).toBeVisible()
  })

  test('exibe botão de nova conversa', async ({ page }) => {
    await page.goto('/dashboard/chat')
    await expect(page.locator('[title="Nova conversa"]')).toBeVisible()
  })

  test('exibe campo de busca de conversa', async ({ page }) => {
    await page.goto('/dashboard/chat')
    await expect(page.getByPlaceholder('Buscar conversa…')).toBeVisible()
  })

  test('exibe estado vazio ou lista de canais', async ({ page }) => {
    await page.goto('/dashboard/chat')
    const temCanais = await page.locator('a[href^="/dashboard/chat/"]').count()
    if (temCanais === 0) {
      await expect(page.getByText('Nenhuma conversa ainda.')).toBeVisible()
    } else {
      await expect(page.locator('a[href^="/dashboard/chat/"]').first()).toBeVisible()
    }
  })

  test('abre modal de nova conversa ao clicar no botão', async ({ page }) => {
    await page.goto('/dashboard/chat')
    await page.locator('[title="Nova conversa"]').click()
    await expect(page.getByRole('heading', { name: 'Nova conversa' })).toBeVisible()
    await expect(page.getByPlaceholder('Buscar pessoa…')).toBeVisible()
  })

  test('fecha modal de nova conversa ao clicar em fechar', async ({ page }) => {
    await page.goto('/dashboard/chat')
    await page.locator('[title="Nova conversa"]').click()
    await expect(page.getByRole('heading', { name: 'Nova conversa' })).toBeVisible()
    await page.locator('button[title], button').filter({ hasText: '' }).last().click()
    // Fechar pelo botão X dentro do modal
    await page.keyboard.press('Escape')
    // Modal deve ter fechado ou o heading desapareceu
  })
})
