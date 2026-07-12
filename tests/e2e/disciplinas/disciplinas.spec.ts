import { test, expect } from '@playwright/test'

test.describe('Página de disciplinas — sem autenticação', () => {
  test('redireciona para login quando não autenticado', async ({ page }) => {
    await page.goto('/dashboard/disciplinas')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })
})

test.describe('Página de disciplinas — autenticado', () => {
  test.use({ storageState: 'tests/.auth/user.json' })

  test.beforeEach(async () => {
    const email = process.env.TEST_USER_EMAIL
    const senha = process.env.TEST_USER_PASSWORD
    test.skip(!email || !senha, 'TEST_USER_EMAIL / TEST_USER_PASSWORD não configurados')
  })

  test('exibe título "Disciplinas"', async ({ page }) => {
    await page.goto('/dashboard/disciplinas')
    await expect(page.getByRole('heading', { name: 'Disciplinas' })).toBeVisible()
  })

  test('exibe botão "Nova"', async ({ page }) => {
    await page.goto('/dashboard/disciplinas')
    await expect(page.getByRole('button', { name: /Nova/i })).toBeVisible()
  })

  test('exibe campo de busca', async ({ page }) => {
    await page.goto('/dashboard/disciplinas')
    await expect(page.getByPlaceholder('Buscar por nome…')).toBeVisible()
  })

  test('exibe seletor de filtro de status', async ({ page }) => {
    await page.goto('/dashboard/disciplinas')
    await expect(page.getByRole('combobox')).toBeVisible()
  })

  test('abre sheet ao clicar em Nova', async ({ page }) => {
    await page.goto('/dashboard/disciplinas')
    await page.getByRole('button', { name: /Nova/i }).click()
    await expect(page.getByText('Nova disciplina')).toBeVisible()
    await expect(page.getByPlaceholder('Ex: Matemática')).toBeVisible()
  })

  test('fecha sheet ao clicar no X', async ({ page }) => {
    await page.goto('/dashboard/disciplinas')
    await page.getByRole('button', { name: /Nova/i }).click()
    await expect(page.getByText('Nova disciplina')).toBeVisible()
    await page.locator('.rounded-t-2xl').getByRole('button').filter({ has: page.locator('.ti-x') }).click()
    await expect(page.getByText('Nova disciplina')).not.toBeVisible()
  })

  test('sheet de nova disciplina exibe campo de tipo', async ({ page }) => {
    await page.goto('/dashboard/disciplinas')
    await page.getByRole('button', { name: /Nova/i }).click()
    await expect(page.getByLabel('Tipo')).toBeVisible()
  })

  test('busca por nome inexistente exibe mensagem de filtro vazio', async ({ page }) => {
    await page.goto('/dashboard/disciplinas')
    const input = page.getByPlaceholder('Buscar por nome…')
    await input.fill('zzzz_nao_existe_xxyy')
    await expect(page.getByText('Nenhum resultado para este filtro.')).toBeVisible()
  })

  test('limpa busca ao clicar no X da busca', async ({ page }) => {
    await page.goto('/dashboard/disciplinas')
    const input = page.getByPlaceholder('Buscar por nome…')
    await input.fill('teste')
    await page.getByRole('button').filter({ has: page.locator('.ti-x') }).first().click()
    await expect(input).toHaveValue('')
  })

  test('estado vazio ou lista de disciplinas exibe conteúdo', async ({ page }) => {
    await page.goto('/dashboard/disciplinas')
    const card = page.locator('.card')
    await expect(card).toBeVisible()
  })

  test('link de disciplinas está no menu lateral', async ({ page }) => {
    await page.goto('/dashboard')
    // Disciplinas fica dentro do grupo colapsável "Configurações"
    await page.getByRole('button', { name: 'Configurações' }).click()
    await expect(page.getByRole('link', { name: 'Disciplinas' })).toBeVisible()
  })
})
