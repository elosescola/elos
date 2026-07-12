import { describe, it, expect } from 'vitest'
import { statusApp } from '@/modules/alunos/utils'

const futuro = () => new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
const passado = () => new Date(Date.now() - 1000).toISOString()

describe('statusApp', () => {
  it('retorna "habilitado" quando aluno tem perfil_id', () => {
    expect(statusApp({ perfil_id: 'uuid-123', convite: null })).toBe('habilitado')
  })

  it('retorna "habilitado" mesmo com convite presente se perfil_id existe', () => {
    expect(statusApp({
      perfil_id: 'uuid-123',
      convite: { status: 'pendente', expira_em: futuro() },
    })).toBe('habilitado')
  })

  it('retorna "registrado" quando não tem perfil nem convite', () => {
    expect(statusApp({ perfil_id: null, convite: null })).toBe('registrado')
  })

  it('retorna "convidado" quando convite está pendente e dentro do prazo', () => {
    expect(statusApp({
      perfil_id: null,
      convite: { status: 'pendente', expira_em: futuro() },
    })).toBe('convidado')
  })

  it('retorna "convidado" mesmo com convite pendente vencido (não existe "expirado" — pode reenviar)', () => {
    expect(statusApp({
      perfil_id: null,
      convite: { status: 'pendente', expira_em: passado() },
    })).toBe('convidado')
  })

  it('retorna "registrado" quando o convite foi cancelado', () => {
    expect(statusApp({
      perfil_id: null,
      convite: { status: 'cancelado', expira_em: futuro() },
    })).toBe('registrado')
  })
})
