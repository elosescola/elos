import { test, expect } from '@playwright/test'

test.describe('Página de onboarding', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/onboarding')
  })

  test('exibe o formulário de cadastro de escola', async ({ page }) => {
    await expect(page.getByText('Cadastre sua escola')).toBeVisible()
    await expect(page.getByText('30 dias grátis · sem cartão de crédito')).toBeVisible()
  })

  test('exibe todos os campos obrigatórios', async ({ page }) => {
    await expect(page.getByLabel('Nome completo *')).toBeVisible()
    await expect(page.getByLabel('E-mail *').first()).toBeVisible()
    await expect(page.getByLabel('Senha *')).toBeVisible()
    await expect(page.getByLabel('Nome da escola *')).toBeVisible()
  })

  test('exibe aviso de proteção LGPD', async ({ page }) => {
    await expect(page.getByText(/protegidos pela LGPD/i)).toBeVisible()
  })

  test('link "Já tem conta?" leva para /auth/login', async ({ page }) => {
    await page.getByRole('link', { name: 'Entrar' }).click()
    await expect(page).toHaveURL('/auth/login')
  })
})
