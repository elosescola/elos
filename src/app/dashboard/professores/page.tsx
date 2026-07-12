import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { listarProfessores, listarDisciplinas } from '@/modules/professores/actions'
import { ProfessoresClient } from './ProfessoresClient'

export default async function ProfessoresPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis')
    .select('perfil')
    .eq('id', user.id)
    .single()

  if (!perfil || !['diretor', 'coordenador'].includes(perfil.perfil)) {
    redirect('/dashboard')
  }

  const [{ professores, convitesSemPerfil }, { disciplinas, segmentosEscola }] = await Promise.all([
    listarProfessores(),
    listarDisciplinas(),
  ])

  const total = professores.length + convitesSemPerfil.length

  return (
    <ProfessoresClient
      professores={professores}
      convitesSemPerfil={convitesSemPerfil}
      disciplinas={disciplinas}
      segmentosEscola={segmentosEscola}
      subtitle={`${total} professor${total !== 1 ? 'es' : ''} cadastrado${total !== 1 ? 's' : ''}`}
    />
  )
}
