import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export default async function DashboardPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis')
    .select('*, escola:escolas(nome, plano, status_assinatura, trial_fim)')
    .eq('id', user.id)
    .single()

  if (!perfil) redirect('/onboarding')

  const escola = (perfil as any).escola
  const diasTrial = escola?.trial_fim
    ? Math.max(0, Math.ceil((new Date(escola.trial_fim).getTime() - Date.now()) / 86400000))
    : 0

  // Stats básicas
  const { count: totalUsuarios } = await supabase
    .from('perfis')
    .select('*', { count: 'exact', head: true })
    .eq('escola_id', perfil.escola_id)

  const { count: convitesPendentes } = await supabase
    .from('convites')
    .select('*', { count: 'exact', head: true })
    .eq('escola_id', perfil.escola_id)
    .eq('status', 'pendente')

  const { count: turmas } = await supabase
    .from('turmas')
    .select('*', { count: 'exact', head: true })
    .eq('escola_id', perfil.escola_id)
    .eq('ativo', true)

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">
            Olá, {perfil.nome.split(' ')[0]}! 👋
          </h1>
          <p className="text-sm text-gray-400 mt-0.5">{escola?.nome}</p>
        </div>
      </div>

      <div className="page-body space-y-6">

        {/* Trial banner */}
        {escola?.status_assinatura === 'trial' && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <i className="ti ti-clock text-amber-600 text-xl" aria-hidden="true" />
              <div>
                <p className="font-medium text-amber-800">Período de teste</p>
                <p className="text-sm text-amber-600">
                  {diasTrial > 0 ? `${diasTrial} dias restantes` : 'Seu período expirou'}
                </p>
              </div>
            </div>
            <a href="/dashboard/assinatura" className="btn-primary btn-sm">
              Ver planos
            </a>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="card px-5 py-4">
            <p className="text-sm text-gray-400 mb-1">Usuários ativos</p>
            <p className="text-3xl font-semibold text-gray-900">{totalUsuarios || 0}</p>
          </div>
          <div className="card px-5 py-4">
            <p className="text-sm text-gray-400 mb-1">Turmas</p>
            <p className="text-3xl font-semibold text-gray-900">{turmas || 0}</p>
          </div>
          <div className="card px-5 py-4">
            <p className="text-sm text-gray-400 mb-1">Convites pendentes</p>
            <p className="text-3xl font-semibold text-gray-900">{convitesPendentes || 0}</p>
          </div>
        </div>

        {/* Ações rápidas */}
        <div>
          <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-3">
            Ações rápidas
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { href: '/dashboard/usuarios', icon: 'ti-user-plus', label: 'Convidar usuário', color: 'bg-elos-50 text-elos-600' },
              { href: '/dashboard/turmas', icon: 'ti-school', label: 'Gerenciar turmas', color: 'bg-purple-50 text-purple-600' },
              { href: '/dashboard/chat', icon: 'ti-message-circle', label: 'Mensagens', color: 'bg-blue-50 text-blue-600' },
              { href: '/dashboard/comunicados', icon: 'ti-speakerphone', label: 'Comunicados', color: 'bg-amber-50 text-amber-600' },
            ].map(item => (
              <a
                key={item.href}
                href={item.href}
                className="card-hover flex flex-col items-center gap-3 p-5 text-center"
              >
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${item.color}`}>
                  <i className={`ti ${item.icon} text-2xl`} aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-gray-700">{item.label}</p>
              </a>
            ))}
          </div>
        </div>

        {/* Getting started checklist */}
        {(totalUsuarios || 0) <= 1 && (
          <div>
            <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-3">
              Configure sua escola
            </h2>
            <div className="card divide-y divide-gray-50">
              {[
                { done: true, label: 'Escola cadastrada', icon: 'ti-building-school' },
                { done: (turmas || 0) > 0, label: 'Criar turmas', href: '/dashboard/turmas', icon: 'ti-school' },
                { done: (totalUsuarios || 0) > 1, label: 'Convidar professores', href: '/dashboard/usuarios', icon: 'ti-users' },
                { done: false, label: 'Convidar alunos e responsáveis', href: '/dashboard/usuarios', icon: 'ti-user-heart' },
                { done: false, label: 'Configurar assinatura', href: '/dashboard/assinatura', icon: 'ti-credit-card' },
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-3 px-5 py-3">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${item.done ? 'bg-elos-400' : 'bg-gray-100'}`}>
                    {item.done
                      ? <i className="ti ti-check text-white text-xs" aria-hidden="true" />
                      : <span className="text-gray-400 text-xs">{i + 1}</span>
                    }
                  </div>
                  {item.href && !item.done
                    ? <a href={item.href} className="text-sm text-elos-600 font-medium hover:underline flex items-center gap-2">
                        <i className={`ti ${item.icon}`} aria-hidden="true" />{item.label}
                      </a>
                    : <p className={`text-sm flex items-center gap-2 ${item.done ? 'text-gray-400 line-through' : 'text-gray-700'}`}>
                        <i className={`ti ${item.icon}`} aria-hidden="true" />{item.label}
                      </p>
                  }
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  )
}
