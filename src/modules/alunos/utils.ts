// Status do registro do aluno no app (não existe status "expirado"):
// registrado = cadastro criado, sem convite ativo
// convidado  = convite enviado, aguardando aceite (mesmo se vencido — pode reenviar)
// habilitado = aceitou o convite e criou o login (perfil_id preenchido)
export type StatusApp = 'habilitado' | 'convidado' | 'registrado'

export function statusApp(aluno: {
  perfil_id: string | null
  convite: { status: string; expira_em: string } | null
}): StatusApp {
  if (aluno.perfil_id) return 'habilitado'
  if (aluno.convite?.status === 'pendente') return 'convidado'
  return 'registrado'
}
