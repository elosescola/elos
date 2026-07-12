import { test, expect } from '@playwright/test'

test.describe('Página de usuários — sem autenticação', () => {
  test('redireciona para login quando não autenticado', async ({ page }) => {
    await page.goto('/dashboard/usuarios')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })
})

test.describe('Página de usuários — autenticado', () => {
  test.use({ storageState: 'tests/.auth/user.json' })

  test.beforeEach(async () => {
    const email = process.env.TEST_USER_EMAIL
    const senha = process.env.TEST_USER_PASSWORD
    test.skip(!email || !senha, 'TEST_USER_EMAIL / TEST_USER_PASSWORD não configurados')
  })

  test('exibe título e contadores do resumo', async ({ page }) => {
    await page.goto('/dashboard/usuarios')
    await expect(page.getByRole('heading', { name: 'Usuários', exact: true })).toBeVisible()
    // Exemplo: "3 colaboradores · 2 professores · 10 alunos · 8 responsáveis"
    await expect(page.getByText(/colaborador.* · .*professor.* · .*aluno.* · .*responsáve/)).toBeVisible()
  })

  test('é uma tela somente de consulta — sem formulário de novo convite', async ({ page }) => {
    await page.goto('/dashboard/usuarios')
    await expect(page.getByText('Novo convite')).toHaveCount(0)
    await expect(page.getByPlaceholder('email@exemplo.com')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Enviar convite' })).toHaveCount(0)
  })

  test('exibe as quatro seções agrupadas com link para o cadastro de origem', async ({ page }) => {
    await page.goto('/dashboard/usuarios')

    await expect(page.getByRole('heading', { name: /Setores/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: /Professores/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: /^Alunos/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: /Responsáveis/ })).toBeVisible()

    const links = page.getByRole('link', { name: 'Gerenciar cadastros' })
    await expect(links).toHaveCount(4)
    await expect(links.nth(0)).toHaveAttribute('href', '/dashboard/setores')
    await expect(links.nth(1)).toHaveAttribute('href', '/dashboard/professores')
    await expect(links.nth(2)).toHaveAttribute('href', '/dashboard/alunos')
  })

  test('badges de situação e registro usam os rótulos padrão do sistema', async ({ page }) => {
    await page.goto('/dashboard/usuarios')
    // Pelo menos um badge de situação (Ativo/Inativo) deve estar visível caso haja gente cadastrada
    const badges = page.locator('.badge')
    const count = await badges.count()
    test.skip(count === 0, 'Nenhuma pessoa cadastrada nesta escola de teste')
    const texts = await badges.allTextContents()
    const validos = ['Ativo', 'Inativo', 'Registrado', 'Convidado', 'Habilitado', 'Cancelado']
    // Todo badge de status deve pertencer ao vocabulário canônico (ou ser etiqueta de perfil/setor)
    expect(texts.some(t => validos.includes(t.trim()))).toBe(true)
  })
})
