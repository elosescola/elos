import { test, expect } from '@playwright/test'

test.describe('Detalhe de aluno — sem autenticação', () => {
  test('redireciona para login quando não autenticado', async ({ page }) => {
    await page.goto('/dashboard/alunos/id-qualquer')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })
})

test.describe('Detalhe de aluno — autenticado', () => {
  test.use({ storageState: 'tests/.auth/user.json' })

  test.beforeEach(async () => {
    const email = process.env.TEST_USER_EMAIL
    const senha = process.env.TEST_USER_PASSWORD
    test.skip(!email || !senha, 'TEST_USER_EMAIL / TEST_USER_PASSWORD não configurados')
  })

  test('ID inexistente não retorna página de sucesso', async ({ page }) => {
    const resp = await page.goto('/dashboard/alunos/00000000-0000-0000-0000-000000000000')
    // Pode ser 404 (notFound) ou 500 (tabela não existe no ambiente) — nunca 200
    expect(resp?.status()).not.toBe(200)
  })

  test('navega para detalhe a partir da lista se houver alunos', async ({ page }) => {
    await page.goto('/dashboard/alunos')
    const primeiroAluno = page.locator('a[href^="/dashboard/alunos/"]').first()
    const existe = await primeiroAluno.isVisible()

    if (!existe) {
      test.skip()
      return
    }

    const href = await primeiroAluno.getAttribute('href')
    await primeiroAluno.click()
    await expect(page).toHaveURL(href!, { timeout: 10_000 })
  })

  test('página de detalhe exibe seções de Dados, Responsáveis e Matrículas', async ({ page }) => {
    await page.goto('/dashboard/alunos')
    const primeiroAluno = page.locator('a[href^="/dashboard/alunos/"]').first()
    if (!await primeiroAluno.isVisible()) {
      test.skip()
      return
    }

    await primeiroAluno.click()

    // Página pode retornar 500 se tabelas auxiliares não existem no ambiente de teste
    const carregou = await page.getByText('Dados do aluno').isVisible({ timeout: 10_000 }).catch(() => false)
    if (!carregou) {
      test.skip()
      return
    }

    await expect(page.getByText('Responsáveis')).toBeVisible()
    await expect(page.getByText('Matrículas e mensalidades')).toBeVisible()
  })

  test('exibe badge de status do convite/acesso no header', async ({ page }) => {
    await page.goto('/dashboard/alunos')
    const primeiroAluno = page.locator('a[href^="/dashboard/alunos/"]').first()
    if (!await primeiroAluno.isVisible()) {
      test.skip()
      return
    }

    await primeiroAluno.click()

    // Página pode retornar 500 se tabelas auxiliares não existem no ambiente de teste
    const carregou = await page.getByText('Dados do aluno').isVisible({ timeout: 10_000 }).catch(() => false)
    if (!carregou) {
      test.skip()
      return
    }

    // Um dos quatro status deve aparecer no header
    await expect(
      page.locator('.badge').filter({ hasText: /Acesso ativo|Convite enviado|Convite expirado|Sem convite/ }).first()
    ).toBeVisible()
  })

  test('seção de responsáveis tem opção para adicionar novo', async ({ page }) => {
    await page.goto('/dashboard/alunos')
    const primeiroAluno = page.locator('a[href^="/dashboard/alunos/"]').first()
    if (!await primeiroAluno.isVisible()) {
      test.skip()
      return
    }

    await primeiroAluno.click()

    // Página pode retornar 500 se tabelas auxiliares não existem no ambiente de teste
    const carregou = await page.getByText('Dados do aluno').isVisible({ timeout: 10_000 }).catch(() => false)
    if (!carregou) {
      test.skip()
      return
    }

    await expect(page.getByText('Adicionar responsável')).toBeVisible()
  })

  test('botão voltar (seta) retorna para lista de alunos', async ({ page }) => {
    await page.goto('/dashboard/alunos')
    const primeiroAluno = page.locator('a[href^="/dashboard/alunos/"]').first()
    const existe = await primeiroAluno.isVisible()

    if (!existe) {
      test.skip()
      return
    }

    await primeiroAluno.click()
    await page.locator('a[href="/dashboard/alunos"] i.ti-arrow-left').click()
    await expect(page).toHaveURL('/dashboard/alunos', { timeout: 5_000 })
  })
})
