import { createClient, createAdminClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { listarEscolaDados } from '@/modules/escola/actions'
import { buscarPerfilUsuario } from '@/modules/escola/profile'
import { EscolaClient } from './EscolaClient'

export default async function EscolaPage() {
  const supabase = createClient()
  const admin = createAdminClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const perfil = await buscarPerfilUsuario(admin, user.id)

  if (!perfil || perfil.perfil !== 'diretor') redirect('/dashboard')

  const dados = await listarEscolaDados()
  if (!dados?.escola) redirect('/dashboard')

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Escola</h1>
          <p className="text-sm text-gray-400 mt-0.5">{dados.escola.nome}</p>
        </div>
      </div>

      <div className="page-body">
        <EscolaClient escola={dados.escola as any} documentos={dados.documentos} />
      </div>
    </div>
  )
}
