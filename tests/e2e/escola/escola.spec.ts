import { test, expect } from '@playwright/test'

test.describe('Página de escola — sem autenticação', () => {
  test('redireciona para login quando não autenticado', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })
})

test.describe('Página de escola — autenticado', () => {
  test.use({ storageState: 'tests/.auth/user.json' })

  test.beforeEach(async () => {
    const email = process.env.TEST_USER_EMAIL
    const senha = process.env.TEST_USER_PASSWORD
    test.skip(!email || !senha, 'TEST_USER_EMAIL / TEST_USER_PASSWORD não configurados')
  })

  test('exibe título "Escola"', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await expect(page.getByRole('heading', { name: 'Escola', exact: true })).toBeVisible()
  })

  test('exibe seção "Dados da escola"', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await expect(page.getByText('Dados da escola', { exact: false })).toBeVisible()
  })

  test('exibe botão "Editar dados"', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await expect(page.getByRole('button', { name: /Editar dados/i })).toBeVisible()
  })

  test('abre formulário de edição ao clicar em Editar dados', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await page.getByRole('button', { name: /Editar dados/i }).click()
    await expect(page.getByLabel(/Nome da escola/i)).toBeVisible()
    await expect(page.getByLabel(/E-mail/i)).toBeVisible()
  })

  test('formulário de edição exibe campos de endereço', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await page.getByRole('button', { name: /Editar dados/i }).click()
    await expect(page.getByLabel(/Rua/i)).toBeVisible()
    await expect(page.getByLabel(/Cidade/i)).toBeVisible()
  })

  test('formulário de edição exibe campos de presença digital', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await page.getByRole('button', { name: /Editar dados/i }).click()
    await expect(page.getByLabel(/Instagram/i)).toBeVisible()
    await expect(page.getByLabel(/Site/i)).toBeVisible()
  })

  test('formulário de edição exibe checkboxes de segmentos', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await page.getByRole('button', { name: /Editar dados/i }).click()
    await expect(page.getByText('Segmentos de atuação')).toBeVisible()
    await expect(page.getByLabel('Educação Infantil')).toBeVisible()
    await expect(page.getByLabel('Ensino Médio')).toBeVisible()
  })

  test('cancela edição ao clicar em Cancelar', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await page.getByRole('button', { name: /Editar dados/i }).click()
    await expect(page.getByLabel(/Nome da escola/i)).toBeVisible()
    await page.getByRole('button', { name: /Cancelar/i }).click()
    await expect(page.getByRole('button', { name: /Editar dados/i })).toBeVisible()
  })

  test('exibe seção de documentos', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await expect(page.getByText('Documentos', { exact: false })).toBeVisible()
  })

  test('exibe botão "Novo documento"', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await expect(page.getByRole('button', { name: /Novo documento/i })).toBeVisible()
  })

  test('abre sheet de novo documento ao clicar no botão', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await page.getByRole('button', { name: /Novo documento/i }).click()
    await expect(page.locator('.rounded-t-2xl').getByText('Novo documento')).toBeVisible()
    await expect(page.getByLabel(/Nome do documento/i)).toBeVisible()
  })

  test('campo "Interno" oculta seletor de segmentos quando marcado', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await page.getByRole('button', { name: /Novo documento/i }).click()
    // Segmentos aparecem por padrão (interno desmarcado)
    // Marcar interno oculta os segmentos
    const checkInterno = page.getByLabel(/Documento interno/i)
    await checkInterno.check()
    // Após marcar como interno, seletor de segmentos não deve ser visível
    await expect(page.getByText('Segmentos de referência')).not.toBeVisible()
  })

  test('fecha sheet ao clicar no X', async ({ page }) => {
    await page.goto('/dashboard/escola')
    await page.getByRole('button', { name: /Novo documento/i }).click()
    await expect(page.locator('.rounded-t-2xl').getByText('Novo documento')).toBeVisible()
    await page.locator('.rounded-t-2xl').getByRole('button').filter({ has: page.locator('.ti-x') }).click()
    await expect(page.getByLabel(/Nome do documento/i)).not.toBeVisible()
  })
})
