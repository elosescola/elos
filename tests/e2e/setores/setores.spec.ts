import { test, expect } from '@playwright/test'

test.describe('Página de setores — sem autenticação', () => {
  test('redireciona para login quando não autenticado', async ({ page }) => {
    await page.goto('/dashboard/setores')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 })
  })
})

test.describe('Página de setores — autenticado', () => {
  test.use({ storageState: 'tests/.auth/user.json' })

  test.beforeEach(async () => {
    const email = process.env.TEST_USER_EMAIL
    const senha = process.env.TEST_USER_PASSWORD
    test.skip(!email || !senha, 'TEST_USER_EMAIL / TEST_USER_PASSWORD não configurados')
  })

  // ── Estrutura básica ───────────────────────────────────────────────────────

  test('exibe título "Setores"', async ({ page }) => {
    await page.goto('/dashboard/setores')
    await expect(page.getByRole('heading', { name: 'Setores' })).toBeVisible()
  })

  test('exibe os setores padrão criados no onboarding', async ({ page }) => {
    await page.goto('/dashboard/setores')
    await expect(page.getByText('Diretoria')).toBeVisible()
    await expect(page.getByText('Secretaria')).toBeVisible()
    await expect(page.getByText('Coordenação')).toBeVisible()
  })

  test('cada card de setor exibe contagem de membros', async ({ page }) => {
    await page.goto('/dashboard/setores')
    // Restringe aos cards para não casar com as options do filtro de status
    const membros = page.locator('.card').getByText(/ativo|registrado|convidado|Sem membros/)
    await expect(membros.first()).toBeVisible()
  })

  // ── Novo setor ─────────────────────────────────────────────────────────────

  test('exibe botão "Novo setor"', async ({ page }) => {
    await page.goto('/dashboard/setores')
    await expect(page.getByRole('button', { name: 'Novo setor' })).toBeVisible()
  })

  test('sheet "Novo setor" abre com abas Padrão e Personalizado', async ({ page }) => {
    await page.goto('/dashboard/setores')
    await page.getByRole('button', { name: 'Novo setor' }).click()
    await expect(page.getByRole('button', { name: 'Padrão' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Personalizado' })).toBeVisible()
  })

  test('aba Personalizado exibe formulário de criação', async ({ page }) => {
    await page.goto('/dashboard/setores')
    await page.getByRole('button', { name: 'Novo setor' }).click()
    await page.getByRole('button', { name: 'Personalizado' }).click()
    await expect(page.getByPlaceholder('Ex: Marketing, TI, RH…')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Criar setor' })).toBeVisible()
  })

  // ── Configurações do setor ─────────────────────────────────────────────────

  test('ícone de configurações aparece em cada setor', async ({ page }) => {
    await page.goto('/dashboard/setores')
    const gearBtns = page.locator('button[title="Configurações do setor"]')
    await expect(gearBtns.first()).toBeVisible()
  })

  test('sheet de configurações abre ao clicar no ícone de engrenagem', async ({ page }) => {
    await page.goto('/dashboard/setores')
    await page.locator('button[title="Configurações do setor"]').first().click()
    await expect(page.getByText('Configurações do setor')).toBeVisible()
  })

  test('sheet de configurações exibe seções de funções, telefones e e-mails', async ({ page }) => {
    await page.goto('/dashboard/setores')
    await page.locator('button[title="Configurações do setor"]').first().click()
    await expect(page.getByText('Funções / Cargos')).toBeVisible()
    await expect(page.getByText('Telefones')).toBeVisible()
    await expect(page.getByText('E-mails')).toBeVisible()
  })

  test('sheet de configurações exibe opção de desativar setor', async ({ page }) => {
    await page.goto('/dashboard/setores')
    await page.locator('button[title="Configurações do setor"]').first().click()
    await expect(page.getByText('Desativar setor')).toBeVisible()
  })

  // ── Novo membro via sheet ──────────────────────────────────────────────────

  test('botão "+ Associar membro" abre sheet de cadastro de colaborador', async ({ page }) => {
    await page.goto('/dashboard/setores')
    // Expande o primeiro setor para revelar o botão
    await page.getByText('Diretoria').click()
    const novoBtn = page.getByRole('button', { name: '+ Associar membro' }).first()
    await expect(novoBtn).toBeVisible()
    await novoBtn.click()
    await expect(page.getByPlaceholder('Nome completo')).toBeVisible()
    await expect(page.getByPlaceholder('email@exemplo.com')).toBeVisible()
    // Cadastro de colaborador inclui admissão/desligamento e foto
    await expect(page.locator('input[name="data_admissao"]')).toBeVisible()
    await expect(page.locator('input[name="foto"]')).toBeVisible()
  })
})
