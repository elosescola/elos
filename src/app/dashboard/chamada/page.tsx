import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { listarMinhasTurmasDisciplinas } from '@/modules/chamada/actions'
import { ChamadaClient } from './ChamadaClient'

export default async function ChamadaPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis').select('perfil').eq('id', user.id).single()

  if (!perfil || perfil.perfil !== 'professor') redirect('/dashboard')

  const { vinculos, chamadas } = await listarMinhasTurmasDisciplinas()

  return <ChamadaClient vinculos={vinculos} chamadas={chamadas} />
}
