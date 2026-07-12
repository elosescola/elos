import { test, expect } from '@playwright/test'

test.describe('Detalhe de turma — sem autenticação', () => {
  test('redireciona para login quando não autenticado', async ({ page }) => {
    await page.goto('/dashboard/turmas/id-qualquer')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })
})

test.describe('Detalhe de turma — autenticado', () => {
  test.use({ storageState: 'tests/.auth/user.json' })

  test.beforeEach(async () => {
    const email = process.env.TEST_USER_EMAIL
    const senha = process.env.TEST_USER_PASSWORD
    test.skip(!email || !senha, 'TEST_USER_EMAIL / TEST_USER_PASSWORD não configurados')
  })

  test('ID inexistente retorna página 404', async ({ page }) => {
    const resp = await page.goto('/dashboard/turmas/00000000-0000-0000-0000-000000000000')
    // Next.js retorna 404 via notFound()
    expect(resp?.status()).toBe(404)
  })

  test('navega para detalhe a partir da lista se houver turmas', async ({ page }) => {
    await page.goto('/dashboard/turmas')
    const primeiraTurma = page.locator('a[href^="/dashboard/turmas/"]').first()
    const existe = await primeiraTurma.isVisible()

    if (!existe) {
      test.skip() // sem turmas cadastradas no ambiente de teste
      return
    }

    const href = await primeiraTurma.getAttribute('href')
    await primeiraTurma.click()
    await expect(page).toHaveURL(href!, { timeout: 10_000 })
  })

  test('página de detalhe exibe seções de Disciplinas e Alunos', async ({ page }) => {
    await page.goto('/dashboard/turmas')
    const primeiraTurma = page.locator('a[href^="/dashboard/turmas/"]').first()
    const existe = await primeiraTurma.isVisible()

    if (!existe) {
      test.skip()
      return
    }

    await primeiraTurma.click()
    await expect(page.getByText('Disciplinas')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText(/Alunos/)).toBeVisible()
  })

  test('botão voltar (seta) navega para a lista de turmas', async ({ page }) => {
    await page.goto('/dashboard/turmas')
    const primeiraTurma = page.locator('a[href^="/dashboard/turmas/"]').first()
    const existe = await primeiraTurma.isVisible()

    if (!existe) {
      test.skip()
      return
    }

    await primeiraTurma.click()
    await page.locator('a[href="/dashboard/turmas"] i.ti-arrow-left').click()
    await expect(page).toHaveURL('/dashboard/turmas', { timeout: 5_000 })
  })
})
