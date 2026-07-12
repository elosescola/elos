type PerfilBasico = {
  id?: string | null
  perfil?: string | null
  escola_id?: string | null
}

export async function buscarPerfilUsuario(adminClient: any, userId: string): Promise<PerfilBasico | null> {
  const [resultadoPorId, resultadoPorAuthUserId] = await Promise.all([
    adminClient.from('perfis').select('id, perfil, escola_id').eq('id', userId).maybeSingle(),
    adminClient.from('perfis').select('id, perfil, escola_id').eq('auth_user_id', userId).maybeSingle(),
  ])

  return (resultadoPorId?.data ?? resultadoPorAuthUserId?.data ?? null) as PerfilBasico | null
}
