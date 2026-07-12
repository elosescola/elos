import { describe, expect, it } from 'vitest'
import { normalizarTurnosDisponibilidade } from '@/modules/professores/utils'

describe('normalizarTurnosDisponibilidade', () => {
  it('retorna array vazio para valores inválidos', () => {
    expect(normalizarTurnosDisponibilidade(undefined)).toEqual([])
    expect(normalizarTurnosDisponibilidade(null)).toEqual([])
    expect(normalizarTurnosDisponibilidade([undefined as unknown as string, 'matutino'])).toEqual(['matutino'])
  })

  it('preserva turnos válidos', () => {
    expect(normalizarTurnosDisponibilidade(['matutino', 'vespertino'])).toEqual(['matutino', 'vespertino'])
  })
})
