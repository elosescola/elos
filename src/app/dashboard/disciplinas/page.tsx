import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { listarDisciplinasGerenciar } from '@/modules/disciplinas/actions'
import { DisciplinasClient } from './DisciplinasClient'

export default async function DisciplinasPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis').select('perfil').eq('id', user.id).single()

  if (!perfil || perfil.perfil !== 'diretor') redirect('/dashboard')

  const { disciplinas, segmentosEscola } = await listarDisciplinasGerenciar()

  const nAtivas = disciplinas.filter(d => d.ativo).length
  const nInativas = disciplinas.filter(d => !d.ativo).length
  const subtitle = `${nAtivas} ativa${nAtivas !== 1 ? 's' : ''}` +
    (nInativas > 0 ? ` · ${nInativas} inativa${nInativas !== 1 ? 's' : ''}` : '')

  return (
    <DisciplinasClient
      disciplinas={disciplinas}
      segmentosEscola={segmentosEscola}
      subtitle={subtitle}
    />
  )
}
