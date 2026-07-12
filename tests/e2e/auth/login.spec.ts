import { test, expect } from '@playwright/test'

test.describe('Página de login', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/auth/login')
  })

  test('exibe o logo e o título da aplicação', async ({ page }) => {
    await expect(page.getByText('elos')).toBeVisible()
    await expect(page.getByText('A escola toda conectada')).toBeVisible()
  })

  test('exibe o formulário com campos de e-mail e senha', async ({ page }) => {
    await expect(page.getByLabel('E-mail')).toBeVisible()
    await expect(page.getByLabel('Senha')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
  })

  test('exibe link para cadastro de escola', async ({ page }) => {
    await expect(page.getByRole('link', { name: 'Cadastre sua escola' })).toBeVisible()
  })

  test('exibe mensagem de erro com credenciais inválidas', async ({ page }) => {
    await page.getByLabel('E-mail').fill('usuario@inexistente.com')
    await page.getByLabel('Senha').fill('senhaerrada123')
    await page.getByRole('button', { name: 'Entrar' }).click()

    await expect(page.getByText('E-mail ou senha incorretos.')).toBeVisible({ timeout: 10_000 })
  })

  test('redireciona para /dashboard após login bem-sucedido', async ({ page }) => {
    // Requer credenciais de teste no ambiente. Pular se não configurado.
    const email = process.env.TEST_USER_EMAIL
    const senha = process.env.TEST_USER_PASSWORD
    test.skip(!email || !senha, 'TEST_USER_EMAIL / TEST_USER_PASSWORD não configurados')

    await page.getByLabel('E-mail').fill(email!)
    await page.getByLabel('Senha').fill(senha!)
    await page.getByRole('button', { name: 'Entrar' }).click()

    await expect(page).toHaveURL('/dashboard', { timeout: 15_000 })
  })
})
