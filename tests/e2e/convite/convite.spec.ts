import { test, expect } from '@playwright/test'

test.describe('Página de convite (/convite/[token])', () => {
  test('token inexistente retorna 404', async ({ page }) => {
    const resp = await page.goto('/convite/token-invalido-que-nao-existe-no-banco')
    expect(resp?.status()).toBe(404)
  })

  test('token com formato UUID inválido também retorna 404', async ({ page }) => {
    const resp = await page.goto('/convite/00000000-0000-0000-0000-000000000000')
    expect(resp?.status()).toBe(404)
  })
})
