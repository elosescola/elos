import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { statusApp } from '@/modules/alunos/utils'

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  habilitado: { label: 'Habilitado', cls: 'badge-green' },
  convidado:  { label: 'Convidado',  cls: 'badge-amber' },
  registrado: { label: 'Registrado', cls: 'badge-blue'  },
}

export default async function AlunosPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis').select('escola_id, perfil').eq('id', user.id).single()

  if (!perfil || !['diretor', 'coordenador', 'secretaria'].includes(perfil.perfil)) {
    redirect('/dashboard')
  }

  const escolaId = perfil.escola_id

  const { data: alunos } = await supabase
    .from('alunos')
    .select('id, matricula, nome, email, perfil_id, foto_url, ativo')
    .eq('escola_id', escolaId)
    .order('nome')

  // Buscar convite mais recente de cada aluno
  const alunoIds = (alunos ?? []).map(a => a.id)
  const { data: convites } = alunoIds.length
    ? await supabase
        .from('convites')
        .select('aluno_cadastro_id, status, expira_em')
        .in('aluno_cadastro_id', alunoIds)
        .order('criado_em', { ascending: false })
    : { data: [] }

  // Último convite por aluno
  const convitePorAluno = (convites ?? []).reduce<Record<string, any>>((acc, c) => {
    const id = (c as any).aluno_cadastro_id
    if (id && !acc[id]) acc[id] = c
    return acc
  }, {})

  const alunosComStatus = (alunos ?? []).map(a => ({
    ...a,
    convite: (convitePorAluno as any)[a.id] ?? null,
  }))

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Alunos</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {alunos?.length || 0} aluno{alunos?.length !== 1 ? 's' : ''} cadastrado{alunos?.length !== 1 ? 's' : ''}
          </p>
        </div>
        <Link href="/dashboard/alunos/novo" className="btn-primary">
          <i className="ti ti-user-plus" aria-hidden="true" />
          Novo aluno
        </Link>
      </div>

      <div className="page-body">
        {alunosComStatus.length > 0 ? (
          <div className="card divide-y divide-gray-50">
            {alunosComStatus.map(aluno => {
              const st = statusApp(aluno)
              const badge = STATUS_BADGE[st]
              return (
                <Link
                  key={aluno.id}
                  href={`/dashboard/alunos/${aluno.id}`}
                  className={`flex items-center gap-4 px-5 py-3 hover:bg-gray-50 transition-colors ${!aluno.ativo ? 'opacity-60' : ''}`}
                >
                  {(aluno as any).foto_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={(aluno as any).foto_url} alt="" className="w-9 h-9 rounded-full object-cover flex-shrink-0" />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-elos-50 flex items-center justify-center text-sm font-medium text-elos-600 flex-shrink-0">
                      {aluno.nome.split(' ')
                        .filter((n: string) => !['da','de','do','dos','das'].includes(n.toLowerCase()))
                        .map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-gray-900">{aluno.nome}</p>
                      <span className={`badge ${badge.cls}`}>
                        {st === 'habilitado' && <i className="ti ti-check text-xs" aria-hidden="true" />}
                        {badge.label}
                      </span>
                      <span className={`badge ${aluno.ativo ? 'badge-green' : 'badge-gray'}`}>
                        {aluno.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5">
                      Matrícula {aluno.matricula}
                      {aluno.email && <> · {aluno.email}</>}
                    </p>
                  </div>
                  <i className="ti ti-chevron-right text-gray-300 flex-shrink-0" aria-hidden="true" />
                </Link>
              )
            })}
          </div>
        ) : (
          <div className="card p-12 text-center">
            <i className="ti ti-user-off text-4xl text-gray-200 block mb-3" aria-hidden="true" />
            <p className="text-sm text-gray-500 font-medium">Nenhum aluno cadastrado</p>
            <p className="text-xs text-gray-400 mt-1 mb-4">
              Cadastre alunos para gerenciar matrículas e enviar convites para o app
            </p>
            <Link href="/dashboard/alunos/novo" className="btn-primary btn-sm inline-flex">
              Cadastrar primeiro aluno
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
