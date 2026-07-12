import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export default async function QrCodePage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis').select('perfil').eq('id', user.id).single()
  if (!perfil) redirect('/auth/login')

  if (perfil.perfil !== 'porteiro') redirect('/dashboard')

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Validar QR Code</h1>
          <p className="text-sm text-gray-400 mt-0.5">Autorização de saída antecipada</p>
        </div>
      </div>

      <div className="page-body">
        <div className="card py-16 text-center">
          <i className="ti ti-qrcode text-4xl text-gray-200 block mb-3" />
          <p className="text-sm text-gray-500 font-medium">Módulo em construção</p>
          <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
            O leitor de QR Code para autorização de saída antecipada
            estará disponível em breve.
          </p>
        </div>
      </div>
    </div>
  )
}
