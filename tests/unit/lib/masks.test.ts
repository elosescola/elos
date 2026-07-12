import { describe, it, expect } from 'vitest'
import { validarCpf } from '@/lib/masks'

describe('validarCpf', () => {
  it('aceita CPF válido com máscara', () => {
    expect(validarCpf('529.982.247-25')).toBe(true)
  })

  it('aceita CPF válido sem máscara', () => {
    expect(validarCpf('52998224725')).toBe(true)
  })

  it('rejeita CPF com dígitos verificadores inválidos', () => {
    expect(validarCpf('529.982.247-24')).toBe(false)
  })

  it('rejeita CPF com todos os dígitos iguais', () => {
    expect(validarCpf('111.111.111-11')).toBe(false)
  })
})
