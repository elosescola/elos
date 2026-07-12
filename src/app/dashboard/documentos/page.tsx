import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export default async function DocumentosPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis').select('perfil').eq('id', user.id).single()
  if (!perfil) redirect('/auth/login')

  if (!['diretor', 'coordenador', 'secretaria'].includes(perfil.perfil)) {
    redirect('/dashboard')
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Documentos</h1>
          <p className="text-sm text-gray-400 mt-0.5">Circulares, contratos e documentos da escola</p>
        </div>
      </div>

      <div className="page-body">
        <div className="card py-16 text-center">
          <i className="ti ti-file-text text-4xl text-gray-200 block mb-3" />
          <p className="text-sm text-gray-500 font-medium">Módulo em construção</p>
          <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
            Compartilhe documentos com famílias pelo chat enquanto
            este módulo de gestão documental é finalizado.
          </p>
          <a href="/dashboard/chat" className="btn-primary mt-5 inline-flex">
            <i className="ti ti-message-circle text-sm" />
            Ir para mensagens
          </a>
        </div>
      </div>
    </div>
  )
}
