import { test as setup } from '@playwright/test'
import path from 'path'
import fs from 'fs'

const authFile = path.join(__dirname, '../.auth/user.json')

setup('autenticação — salvar sessão', async ({ page }) => {
  const email = process.env.TEST_USER_EMAIL
  const senha = process.env.TEST_USER_PASSWORD

  fs.mkdirSync(path.dirname(authFile), { recursive: true })

  if (!email || !senha) {
    fs.writeFileSync(authFile, JSON.stringify({ cookies: [], origins: [] }))
    return
  }

  await page.goto('/auth/login')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill(senha)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL('/dashboard', { timeout: 15_000 })

  await page.context().storageState({ path: authFile })
})
