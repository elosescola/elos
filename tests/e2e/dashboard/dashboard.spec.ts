import { test, expect } from '@playwright/test'

test.describe('Dashboard home — sem autenticação', () => {
  test('redireciona para login quando não autenticado', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })
})

test.describe('Dashboard home — autenticado', () => {
  test.use({ storageState: 'tests/.auth/user.json' })

  test.beforeEach(async ({ page }) => {
    const email = process.env.TEST_USER_EMAIL
    const senha = process.env.TEST_USER_PASSWORD
    test.skip(!email || !senha, 'TEST_USER_EMAIL / TEST_USER_PASSWORD não configurados')
    await page.goto('/dashboard')
  })

  test('exibe saudação com o primeiro nome do usuário', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    // O heading começa com "Olá,"
    await expect(page.getByText(/Olá,/)).toBeVisible()
  })

  test('exibe os três cards de estatísticas', async ({ page }) => {
    // exact: true → case-sensitive + whole-string, evita colisão com
    // "Gerenciar turmas" / "Criar turmas" que existem no mesmo page-body
    const corpo = page.locator('.page-body')
    await expect(corpo.getByText('Usuários ativos', { exact: true })).toBeVisible()
    await expect(corpo.getByText('Turmas', { exact: true })).toBeVisible()
    await expect(corpo.getByText('Convites pendentes', { exact: true })).toBeVisible()
  })

  test('exibe seção de ações rápidas', async ({ page }) => {
    await expect(page.getByText('Ações rápidas')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Convidar usuário' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Gerenciar turmas' })).toBeVisible()
  })

  test('link "Convidar usuário" aponta para /dashboard/usuarios', async ({ page }) => {
    const link = page.getByRole('link', { name: 'Convidar usuário' })
    await expect(link).toHaveAttribute('href', '/dashboard/usuarios')
  })

  test('link "Gerenciar turmas" aponta para /dashboard/turmas', async ({ page }) => {
    const link = page.getByRole('link', { name: 'Gerenciar turmas' })
    await expect(link).toHaveAttribute('href', '/dashboard/turmas')
  })

  test('botão "Ver planos" no banner de trial aponta para /dashboard/assinatura', async ({ page }) => {
    const banner = page.getByRole('link', { name: 'Ver planos' })
    // O banner aparece só durante o trial; só verifica se estiver visível
    const visible = await banner.isVisible()
    if (visible) {
      await expect(banner).toHaveAttribute('href', '/dashboard/assinatura')
    }
  })
})
