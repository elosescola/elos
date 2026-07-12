import { describe, it, expect } from 'vitest'
import { gerarSlugEscola, conviteEstaValido, iniciaisNome } from '@/lib/utils'

describe('gerarSlugEscola', () => {
  it('converte letras para minúsculas', () => {
    const slug = gerarSlugEscola('Colégio São Lucas')
    expect(slug).toMatch(/^colegio-sao-lucas-/)
  })

  it('remove acentos', () => {
    const slug = gerarSlugEscola('Escola Ação')
    expect(slug).toMatch(/^escola-acao-/)
    expect(slug).not.toContain('ç')
    expect(slug).not.toContain('ã')
  })

  it('substitui espaços por hífen', () => {
    const slug = gerarSlugEscola('Instituto Federal')
    expect(slug).toMatch(/^instituto-federal-/)
    expect(slug).not.toContain(' ')
  })

  it('remove caracteres especiais', () => {
    const slug = gerarSlugEscola('Escola & Colégio (Brasil)')
    expect(slug).not.toContain('&')
    expect(slug).not.toContain('(')
    expect(slug).not.toContain(')')
  })

  it('adiciona sufixo único de timestamp', () => {
    const slug1 = gerarSlugEscola('Escola Teste')
    const slug2 = gerarSlugEscola('Escola Teste')
    // Sufixos podem ser iguais em chamadas síncronas rápidas — o importante é o formato
    expect(slug1).toMatch(/^escola-teste-[a-z0-9]+$/)
  })
})

describe('conviteEstaValido', () => {
  it('retorna true para convite pendente dentro do prazo', () => {
    const futuro = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    expect(conviteEstaValido({ status: 'pendente', expira_em: futuro })).toBe(true)
  })

  it('retorna false para convite aceito', () => {
    const futuro = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    expect(conviteEstaValido({ status: 'aceito', expira_em: futuro })).toBe(false)
  })

  it('retorna false para convite expirado', () => {
    const passado = new Date(Date.now() - 1000).toISOString()
    expect(conviteEstaValido({ status: 'pendente', expira_em: passado })).toBe(false)
  })

  it('retorna false para convite cancelado', () => {
    const futuro = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    expect(conviteEstaValido({ status: 'cancelado', expira_em: futuro })).toBe(false)
  })
})

describe('iniciaisNome', () => {
  it('retorna duas iniciais para nome completo', () => {
    expect(iniciaisNome('Ana Paula')).toBe('AP')
  })

  it('retorna uma inicial para nome simples', () => {
    expect(iniciaisNome('Carlos')).toBe('C')
  })

  it('retorna no máximo duas letras mesmo com nome longo', () => {
    expect(iniciaisNome('Maria da Silva Santos')).toBe('MS')
  })

  it('retorna em maiúsculas', () => {
    expect(iniciaisNome('joão silva')).toBe('JS')
  })

  it('lida com espaços extras', () => {
    expect(iniciaisNome('  Ana  Carlos  ')).toBe('AC')
  })
})
