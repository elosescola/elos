import { test, expect } from '@playwright/test'

test.describe('Página de alunos — sem autenticação', () => {
  test('redireciona para login quando não autenticado', async ({ page }) => {
    await page.goto('/dashboard/alunos')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })

  test('redireciona para login em /dashboard/alunos/novo', async ({ page }) => {
    await page.goto('/dashboard/alunos/novo')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })
})

test.describe('Página de alunos — autenticado', () => {
  test.use({ storageState: 'tests/.auth/user.json' })

  test.beforeEach(async () => {
    const email = process.env.TEST_USER_EMAIL
    const senha = process.env.TEST_USER_PASSWORD
    test.skip(!email || !senha, 'TEST_USER_EMAIL / TEST_USER_PASSWORD não configurados')
  })

  test('exibe título e botão "Novo aluno"', async ({ page }) => {
    await page.goto('/dashboard/alunos')
    await expect(page.getByRole('heading', { name: 'Alunos' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Novo aluno' })).toBeVisible()
  })

  test('exibe contador de alunos cadastrados', async ({ page }) => {
    await page.goto('/dashboard/alunos')
    // Pode aparecer no header ("N alunos cadastrados") e no empty-state — .first() evita strict mode
    await expect(page.getByText(/aluno.*cadastrado/i).first()).toBeVisible()
  })

  test('botão "Novo aluno" navega para o formulário', async ({ page }) => {
    await page.goto('/dashboard/alunos')
    await page.getByRole('link', { name: 'Novo aluno' }).click()
    await expect(page).toHaveURL('/dashboard/alunos/novo', { timeout: 5_000 })
  })

  test('novo aluno exibe somente os dados básicos', async ({ page }) => {
    await page.goto('/dashboard/alunos/novo')
    await expect(page.getByRole('heading', { name: 'Novo aluno' })).toBeVisible()
    await expect(page.getByPlaceholder('2026001')).toBeVisible()
    await expect(page.getByPlaceholder('Nome do aluno')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Salvar e continuar' })).toBeVisible()
    // Endereço e filiação ficam na tela de edição, aberta após salvar
    await expect(page.getByText('Endereço')).not.toBeVisible()
    await expect(page.getByText('Responsáveis')).not.toBeVisible()
  })

  test('campo de CPF aplica máscara automaticamente', async ({ page }) => {
    await page.goto('/dashboard/alunos/novo')
    const cpf = page.getByPlaceholder('000.000.000-00')
    await cpf.fill('12345678901')
    await expect(cpf).toHaveValue('123.456.789-01')
  })

  test('campo de telefone aplica máscara automaticamente', async ({ page }) => {
    await page.goto('/dashboard/alunos/novo')
    const tel = page.getByPlaceholder('(11) 99999-9999')
    await tel.fill('11987654321')
    await expect(tel).toHaveValue('(11) 98765-4321')
  })

  test('botão cancelar volta para a lista de alunos', async ({ page }) => {
    await page.goto('/dashboard/alunos/novo')
    await page.getByRole('link', { name: 'Cancelar' }).click()
    await expect(page).toHaveURL('/dashboard/alunos', { timeout: 5_000 })
  })

  test('botão voltar (seta) em novo aluno retorna para lista', async ({ page }) => {
    await page.goto('/dashboard/alunos/novo')
    await page.locator('a[href="/dashboard/alunos"] i.ti-arrow-left').click()
    await expect(page).toHaveURL('/dashboard/alunos', { timeout: 5_000 })
  })

  test('submeter formulário vazio exibe validação HTML dos campos obrigatórios', async ({ page }) => {
    await page.goto('/dashboard/alunos/novo')
    await page.getByRole('button', { name: 'Salvar e continuar' }).click()
    // O navegador bloqueia envio — a URL não muda
    await expect(page).toHaveURL('/dashboard/alunos/novo')
  })
})
