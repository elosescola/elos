import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { listarMeusCanais } from '@/modules/chat/actions'
import { ChatPageLayout } from '@/components/chat/ChatPageLayout'

export default async function ChatLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis')
    .select('id, nome, perfil')
    .eq('id', user.id)
    .single()

  const canais = await listarMeusCanais()

  return (
    <ChatPageLayout canais={canais as any} perfil={perfil}>
      {children}
    </ChatPageLayout>
  )
}
