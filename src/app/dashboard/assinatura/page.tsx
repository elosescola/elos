import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { criarCheckout, criarPortalFaturamento } from '@/modules/stripe/actions'

export default async function AssinaturaPage({
  searchParams,
}: {
  searchParams: { sucesso?: string }
}) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis')
    .select('escola_id, perfil')
    .eq('id', user.id)
    .single()

  if (!perfil || perfil.perfil !== 'diretor') redirect('/dashboard')

  const { data: escola } = await supabase
    .from('escolas')
    .select('nome, plano, status_assinatura, trial_fim, stripe_subscription_id')
    .eq('id', perfil.escola_id)
    .single()

  const temAssinatura = !!escola?.stripe_subscription_id
  const diasRestantes = escola?.trial_fim
    ? Math.max(0, Math.ceil((new Date(escola.trial_fim).getTime() - Date.now()) / 86400000))
    : 0

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Assinatura</h1>
          <p className="text-sm text-gray-400 mt-0.5">{escola?.nome}</p>
        </div>
      </div>

      <div className="page-body max-w-3xl">

        {searchParams.sucesso && (
          <div className="bg-elos-50 border border-elos-200 rounded-2xl px-5 py-4 mb-6 flex items-center gap-3">
            <i className="ti ti-circle-check text-elos-600 text-2xl" aria-hidden="true" />
            <div>
              <p className="font-medium text-elos-700">Assinatura ativada!</p>
              <p className="text-sm text-elos-600">Obrigado. Sua escola agora tem acesso completo ao elos.</p>
            </div>
          </div>
        )}

        {/* Status atual */}
        <div className="card p-5 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-400 mb-1">Plano atual</p>
              <p className="text-2xl font-medium text-gray-900 capitalize">{escola?.plano || 'trial'}</p>
              <p className="text-sm mt-1">
                {escola?.status_assinatura === 'trial'
                  ? <span className="text-amber-600">Período de teste · {diasRestantes} dias restantes</span>
                  : escola?.status_assinatura === 'ativa'
                  ? <span className="text-elos-600">Assinatura ativa</span>
                  : <span className="text-red-500">Assinatura {escola?.status_assinatura}</span>
                }
              </p>
            </div>
            {temAssinatura && (
              <form action={criarPortalFaturamento as any}>
                <button type="submit" className="btn-secondary">
                  <i className="ti ti-settings" aria-hidden="true" />
                  Gerenciar cobrança
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Planos */}
        {!temAssinatura && (
          <>
            <h2 className="text-base font-medium text-gray-900 mb-4">Escolha seu plano</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

              {/* Plano Base */}
              <div className="card p-6 border-2 border-gray-100 hover:border-elos-200 transition-all">
                <p className="text-sm font-medium text-gray-400 mb-1">Base</p>
                <p className="text-3xl font-semibold text-gray-900 mb-1">
                  R$ 15 <span className="text-base font-normal text-gray-400">/aluno/mês</span>
                </p>
                <p className="text-xs text-gray-400 mb-5">Mínimo R$ 1.500/mês</p>
                <ul className="space-y-2 mb-6">
                  {[
                    'Comunicação escola-família',
                    'Caderneta digital do professor',
                    'QR code de autorização de saída',
                    'IA assistente por contato',
                    'Radar de atenção',
                  ].map(f => (
                    <li key={f} className="flex items-start gap-2 text-sm text-gray-600">
                      <i className="ti ti-check text-elos-500 mt-0.5 flex-shrink-0" aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>
                <form action={criarCheckout.bind(null, 'base') as any}>
                  <button type="submit" className="btn-secondary w-full">
                    Assinar plano Base
                  </button>
                </form>
              </div>

              {/* Plano Pro */}
              <div className="card p-6 border-2 border-elos-400 relative">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="bg-elos-400 text-white text-xs font-medium px-3 py-1 rounded-full">
                    Recomendado
                  </span>
                </div>
                <p className="text-sm font-medium text-gray-400 mb-1">Pro</p>
                <p className="text-3xl font-semibold text-gray-900 mb-1">
                  R$ 20 <span className="text-base font-normal text-gray-400">/aluno/mês</span>
                </p>
                <p className="text-xs text-gray-400 mb-5">Mínimo R$ 2.000/mês</p>
                <ul className="space-y-2 mb-6">
                  {[
                    'Tudo do plano Base',
                    'EduChat Studio (IA para professor)',
                    'Analytics avançado',
                    'Multi-unidade e redes',
                    'White label da plataforma',
                    'DPO compartilhado incluso',
                  ].map(f => (
                    <li key={f} className="flex items-start gap-2 text-sm text-gray-600">
                      <i className="ti ti-check text-elos-500 mt-0.5 flex-shrink-0" aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>
                <form action={criarCheckout.bind(null, 'pro') as any}>
                  <button type="submit" className="btn-primary w-full">
                    Assinar plano Pro
                  </button>
                </form>
              </div>

            </div>
            <p className="text-xs text-gray-400 text-center mt-4">
              Pagamento seguro via Stripe · Cancele a qualquer momento
            </p>
          </>
        )}

      </div>
    </div>
  )
}
