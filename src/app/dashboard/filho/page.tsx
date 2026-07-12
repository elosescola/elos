import { createClient, createAdminClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default async function FilhoPage() {
  const supabase  = createClient()
  const admin     = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis').select('perfil, escola_id').eq('id', user.id).single()
  if (!perfil) redirect('/auth/login')
  if (perfil.perfil !== 'responsavel') redirect('/dashboard')

  // Busca alunos vinculados a este responsável
  const { data: vinculos } = await admin
    .from('vinculos_responsavel')
    .select(`
      aluno_id,
      grau_parentesco,
      aluno:perfis!vinculos_responsavel_aluno_id_fkey(id, nome, avatar_url)
    `)
    .eq('responsavel_id', user.id)

  const filhos = (vinculos ?? []).map((v: any) => ({
    id: v.aluno?.id as string,
    nome: v.aluno?.nome as string,
    avatar_url: v.aluno?.avatar_url as string | null,
    grau: v.grau_parentesco as string,
  })).filter(f => f.id)

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">
            {filhos.length === 1 ? 'Meu filho' : 'Meus filhos'}
          </h1>
          <p className="text-sm text-gray-400 mt-0.5">Acompanhamento escolar</p>
        </div>
      </div>

      <div className="page-body space-y-3">
        {filhos.length === 0 ? (
          <div className="card py-16 text-center">
            <i className="ti ti-user-heart text-4xl text-gray-200 block mb-3" />
            <p className="text-sm text-gray-500 font-medium">Nenhum vínculo encontrado</p>
            <p className="text-xs text-gray-400 mt-1">
              Entre em contato com a secretaria da escola para vincular sua conta ao seu filho.
            </p>
          </div>
        ) : filhos.map(filho => (
          <div key={filho.id} className="card px-5 py-4">
            <div className="flex items-center gap-4">
              {filho.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={filho.avatar_url} alt="" className="w-14 h-14 rounded-full object-cover shrink-0" />
              ) : (
                <div className="w-14 h-14 rounded-full bg-elos-100 flex items-center justify-center shrink-0">
                  <i className="ti ti-user text-2xl text-elos-600" />
                </div>
              )}
              <div className="flex-1">
                <p className="font-medium text-gray-800">{filho.nome}</p>
                <p className="text-sm text-gray-400">{filho.grau}</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link href="/dashboard/chat" className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-gray-100 hover:border-elos-100 hover:bg-elos-50 transition-colors text-sm text-gray-700">
                <i className="ti ti-message-circle text-elos-400" />
                Mensagens
              </Link>
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-gray-100 text-sm text-gray-300 cursor-not-allowed">
                <i className="ti ti-chart-bar text-gray-300" />
                Notas (em breve)
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
