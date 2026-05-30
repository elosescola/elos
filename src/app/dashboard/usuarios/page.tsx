import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { criarConvite, cancelarConvite, reenviarConvite } from '@/lib/actions/convites'
import type { PerfilUsuario } from '@/types'

const LABEL_PERFIL: Record<PerfilUsuario, string> = {
  diretor: 'Diretor(a)',
  coordenador: 'Coordenador(a)',
  professor: 'Professor(a)',
  secretaria: 'Secretaria',
  biblioteca: 'Biblioteca',
  cantina: 'Cantina',
  porteiro: 'Porteiro(a)',
  aluno: 'Aluno(a)',
  responsavel: 'Responsável',
}

const COR_PERFIL: Record<string, string> = {
  diretor: 'badge-green',
  coordenador: 'badge-amber',
  professor: 'badge-purple',
  secretaria: 'badge-blue',
  biblioteca: 'badge-coral',
  cantina: 'badge-green',
  porteiro: 'badge-gray',
  aluno: 'badge-green',
  responsavel: 'badge-amber',
}

export default async function UsuariosPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: meuPerfil } = await supabase
    .from('perfis').select('escola_id, perfil').eq('id', user.id).single()

  if (!meuPerfil || !['diretor', 'secretaria', 'coordenador'].includes(meuPerfil.perfil)) {
    redirect('/dashboard')
  }

  const escolaId = meuPerfil.escola_id

  // Buscar usuários ativos
  const { data: usuarios } = await supabase
    .from('perfis')
    .select('*')
    .eq('escola_id', escolaId)
    .eq('ativo', true)
    .order('nome')

  // Buscar convites pendentes
  const { data: convites } = await supabase
    .from('convites')
    .select('*, turma:turmas(nome)')
    .eq('escola_id', escolaId)
    .eq('status', 'pendente')
    .order('criado_em', { ascending: false })

  // Buscar turmas para o formulário
  const { data: turmas } = await supabase
    .from('turmas')
    .select('id, nome, serie')
    .eq('escola_id', escolaId)
    .eq('ativo', true)
    .order('serie')

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Usuários</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {usuarios?.length || 0} ativos · {convites?.length || 0} convites pendentes
          </p>
        </div>
        {/* Modal de convite via dialog */}
        <button
          id="btn-novo-convite"
          className="btn-primary"
          onClick={undefined}
          data-dialog="convite"
        >
          <i className="ti ti-user-plus" aria-hidden="true" />
          Convidar pessoa
        </button>
      </div>

      <div className="page-body space-y-6">

        {/* Convites pendentes */}
        {convites && convites.length > 0 && (
          <section>
            <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-3">
              Convites pendentes
            </h2>
            <div className="card divide-y divide-gray-50">
              {convites.map(c => (
                <div key={c.id} className="flex items-center gap-4 px-5 py-3">
                  <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                    <i className="ti ti-mail text-gray-400 text-base" aria-hidden="true" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {c.nome || c.email}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <p className="text-xs text-gray-400">{c.email}</p>
                      {(c as any).turma && (
                        <span className="text-xs text-gray-300">· {(c as any).turma.nome}</span>
                      )}
                    </div>
                  </div>
                  <span className={`badge ${COR_PERFIL[c.perfil] || 'badge-gray'}`}>
                    {LABEL_PERFIL[c.perfil]}
                  </span>
                  <div className="flex items-center gap-1">
                    <form action={reenviarConvite.bind(null, c.id)}>
                      <button type="submit" className="btn-ghost btn-sm" title="Reenviar">
                        <i className="ti ti-send" aria-hidden="true" />
                      </button>
                    </form>
                    <form action={cancelarConvite.bind(null, c.id)}>
                      <button type="submit" className="btn-danger btn-sm" title="Cancelar">
                        <i className="ti ti-x" aria-hidden="true" />
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Formulário de convite inline */}
        <section>
          <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-3">
            Novo convite
          </h2>
          <div className="card p-5">
            <form action={async (fd) => {
              'use server'
              await criarConvite({
                email: fd.get('email') as string,
                perfil: fd.get('perfil') as PerfilUsuario,
                nome: fd.get('nome') as string,
                turma_id: fd.get('turma_id') as string || undefined,
              })
            }} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Nome (opcional)</label>
                <input name="nome" type="text" className="input" placeholder="Nome da pessoa" />
              </div>
              <div>
                <label className="label">E-mail *</label>
                <input name="email" type="email" className="input" placeholder="email@exemplo.com" required />
              </div>
              <div>
                <label className="label">Papel *</label>
                <select name="perfil" className="input" required>
                  <option value="">Selecione...</option>
                  {Object.entries(LABEL_PERFIL).map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Turma (alunos)</label>
                <select name="turma_id" className="input">
                  <option value="">Nenhuma</option>
                  {turmas?.map(t => (
                    <option key={t.id} value={t.id}>{t.serie} — {t.nome}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <button type="submit" className="btn-primary">
                  <i className="ti ti-send" aria-hidden="true" />
                  Enviar convite
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Lista de usuários */}
        <section>
          <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-3">
            Usuários ativos
          </h2>
          <div className="card divide-y divide-gray-50">
            {usuarios?.map(u => (
              <div key={u.id} className="flex items-center gap-4 px-5 py-3">
                <div className="w-9 h-9 rounded-full bg-elos-50 flex items-center justify-center text-sm font-medium text-elos-600 flex-shrink-0">
                  {u.nome.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{u.nome}</p>
                  <p className="text-xs text-gray-400 truncate">{u.email}</p>
                </div>
                <span className={`badge ${COR_PERFIL[u.perfil] || 'badge-gray'}`}>
                  {LABEL_PERFIL[u.perfil as PerfilUsuario]}
                </span>
                <div className="w-2 h-2 rounded-full bg-elos-400 flex-shrink-0" title="Ativo" />
              </div>
            ))}
            {(!usuarios || usuarios.length === 0) && (
              <div className="px-5 py-10 text-center text-sm text-gray-400">
                Nenhum usuário ainda. Envie convites!
              </div>
            )}
          </div>
        </section>

      </div>
    </div>
  )
}
