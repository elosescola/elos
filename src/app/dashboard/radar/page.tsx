import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export default async function RadarPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis').select('perfil').eq('id', user.id).single()
  if (!perfil) redirect('/auth/login')

  if (!['diretor', 'coordenador'].includes(perfil.perfil)) redirect('/dashboard')

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Radar de Atenção</h1>
          <p className="text-sm text-gray-400 mt-0.5">Alunos que precisam de atenção pedagógica</p>
        </div>
      </div>

      <div className="page-body">
        <div className="card py-16 text-center">
          <i className="ti ti-radar text-4xl text-gray-200 block mb-3" />
          <p className="text-sm text-gray-500 font-medium">Disponível na Release 1.0</p>
          <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
            O Radar de Atenção usa IA para identificar alunos com padrões
            preocupantes de presença, notas e participação.
            Estará disponível após 6 meses de uso para geração de dados suficientes.
          </p>
        </div>
      </div>
    </div>
  )
}
