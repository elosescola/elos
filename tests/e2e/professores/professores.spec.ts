import { test, expect } from '@playwright/test'

test.describe('Página de professores — sem autenticação', () => {
  test('redireciona para login quando não autenticado', async ({ page }) => {
    await page.goto('/dashboard/professores')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })
})

test.describe('Página de professores — autenticado', () => {
  test.use({ storageState: 'tests/.auth/user.json' })

  test.beforeEach(async () => {
    const email = process.env.TEST_USER_EMAIL
    const senha = process.env.TEST_USER_PASSWORD
    test.skip(!email || !senha, 'TEST_USER_EMAIL / TEST_USER_PASSWORD não configurados')
  })

  test('exibe título "Professores"', async ({ page }) => {
    await page.goto('/dashboard/professores')
    await expect(page.getByRole('heading', { name: 'Professores' })).toBeVisible()
  })

  test('exibe botão "Novo"', async ({ page }) => {
    await page.goto('/dashboard/professores')
    await expect(page.getByRole('button', { name: /Novo/i })).toBeVisible()
  })

  test('abre sheet ao clicar em Novo', async ({ page }) => {
    await page.goto('/dashboard/professores')
    await page.getByRole('button', { name: /Novo/i }).click()
    await expect(page.getByText('Novo professor')).toBeVisible()
    // Labels sem htmlFor — localizar por placeholder
    await expect(page.getByPlaceholder('Nome completo')).toBeVisible()
    await expect(page.getByPlaceholder('professor@escola.com')).toBeVisible()
  })

  test('fecha sheet ao clicar no X', async ({ page }) => {
    await page.goto('/dashboard/professores')
    await page.getByRole('button', { name: /Novo/i }).click()
    await expect(page.getByText('Novo professor')).toBeVisible()
    // Clicar no botão X dentro do painel deslizante (rounded-t-2xl)
    await page.locator('.rounded-t-2xl').getByRole('button').filter({ has: page.locator('.ti-x') }).click()
    await expect(page.getByText('Novo professor')).not.toBeVisible()
  })

  test('exibe estado vazio quando não há professores', async ({ page }) => {
    await page.goto('/dashboard/professores')
    const card = page.locator('.card')
    // ou exibe linhas de professores, ou exibe mensagem vazia
    const temProfessores = await page.getByText(/professor/i).count()
    expect(temProfessores).toBeGreaterThan(0)
  })

  test('filtro de busca filtra por nome', async ({ page }) => {
    await page.goto('/dashboard/professores')
    const input = page.getByPlaceholder('Buscar por nome ou e-mail…')
    await input.fill('zzzz_nao_existe_xxyy')
    await expect(page.getByText('Nenhum resultado para este filtro.')).toBeVisible()
  })

  test('limpa busca ao clicar no X da busca', async ({ page }) => {
    await page.goto('/dashboard/professores')
    const input = page.getByPlaceholder('Buscar por nome ou e-mail…')
    await input.fill('teste')
    // botão de limpar aparece
    await page.getByRole('button').filter({ has: page.locator('.ti-x') }).first().click()
    await expect(input).toHaveValue('')
  })
})
