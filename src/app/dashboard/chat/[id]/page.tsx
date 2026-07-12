import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { buscarCanal, buscarMensagens } from '@/modules/chat/actions'
import { MensagemThread } from '@/components/chat/MensagemThread'

interface Props {
  params: { id: string }
}

export default async function CanalPage({ params }: Props) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const [canal, msgData, { data: participacao }] = await Promise.all([
    buscarCanal(params.id),
    buscarMensagens(params.id),
    supabase
      .from('canal_participantes')
      .select('papel')
      .eq('canal_id', params.id)
      .eq('usuario_id', user.id)
      .single(),
  ])

  if (!canal) notFound()

  const papelNoCanal = (participacao?.papel ?? 'membro') as 'membro' | 'admin' | 'readonly'

  return (
    <MensagemThread
      canal={canal as any}
      mensagensIniciais={msgData.mensagens as any}
      temMaisAntigos={msgData.temMais}
      perfilId={user.id}
      papelNoCanal={papelNoCanal}
    />
  )
}
