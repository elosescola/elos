import { test, expect } from '@playwright/test'

test.describe('Página de turmas — sem autenticação', () => {
  test('redireciona para login quando não autenticado', async ({ page }) => {
    await page.goto('/dashboard/turmas')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })
})

test.describe('Página de turmas — autenticado', () => {
  test.use({ storageState: 'tests/.auth/user.json' })

  test.beforeEach(async () => {
    const email = process.env.TEST_USER_EMAIL
    const senha = process.env.TEST_USER_PASSWORD
    test.skip(!email || !senha, 'TEST_USER_EMAIL / TEST_USER_PASSWORD não configurados')
  })

  test('exibe título e contador de turmas', async ({ page }) => {
    await page.goto('/dashboard/turmas')
    await expect(page.getByRole('heading', { name: 'Turmas' })).toBeVisible()
    await expect(page.getByText(/turma.*ativa/i)).toBeVisible()
  })

  test('filtro de ano é obrigatório e vem preenchido com o ano atual', async ({ page }) => {
    await page.goto('/dashboard/turmas')
    const anoSelect = page.locator('select').first()
    await expect(anoSelect).toBeVisible()
    await expect(anoSelect).toHaveValue(String(new Date().getFullYear()))
  })

  test('botão "Novo" abre o sheet com o formulário da turma', async ({ page }) => {
    await page.goto('/dashboard/turmas')
    await page.getByRole('button', { name: 'Novo' }).click()
    await expect(page.getByText('Nova turma')).toBeVisible()
    await expect(page.locator('input[name="ano"]')).toBeVisible()
    await expect(page.locator('select[name="segmento"]')).toBeVisible()
    await expect(page.locator('select[name="serie"]')).toBeVisible()
    await expect(page.getByPlaceholder('Ex: A, B, Turma 1')).toBeVisible()
    await expect(page.locator('select[name="turno"]')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Salvar' })).toBeVisible()
  })

  test('série é lista fixa dependente do segmento', async ({ page }) => {
    await page.goto('/dashboard/turmas')
    await page.getByRole('button', { name: 'Novo' }).click()

    const serie = page.locator('select[name="serie"]')
    await expect(serie).toBeDisabled()

    await page.locator('select[name="segmento"]').selectOption('Fundamental II')
    await expect(serie).toBeEnabled()
    await expect(serie.locator('option[value="6º ano"]')).toHaveCount(1)
    await expect(serie.locator('option[value="9º ano"]')).toHaveCount(1)
  })

  test('select de turno contém as opções esperadas', async ({ page }) => {
    await page.goto('/dashboard/turmas')
    await page.getByRole('button', { name: 'Novo' }).click()
    const select = page.locator('select[name="turno"]')
    await expect(select.locator('option[value="Manhã"]')).toHaveCount(1)
    await expect(select.locator('option[value="Tarde"]')).toHaveCount(1)
    await expect(select.locator('option[value="Integral"]')).toHaveCount(1)
  })

  test('exibe estado vazio ou lista de turmas do ano', async ({ page }) => {
    await page.goto('/dashboard/turmas')
    const ano = new Date().getFullYear()
    const temTurmas = await page.locator('.card .ti-school').count()
    if (temTurmas === 0) {
      await expect(page.getByText(`Nenhuma turma em ${ano}`)).toBeVisible()
    } else {
      await expect(page.locator('.card .ti-school').first()).toBeVisible()
    }
  })
})
