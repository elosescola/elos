import { cookies } from 'next/headers'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Sidebar } from '@/components/layout/sidebar'
import type { MenuItem } from '@/components/layout/sidebar'

const MENUS: Record<string, MenuItem[]> = {
  diretor: [
    { href: '/dashboard',             icon: 'ti-home',           label: 'Início' },
    { href: '/dashboard/turmas',      icon: 'ti-school',         label: 'Turmas' },
    { href: '/dashboard/professores', icon: 'ti-chalkboard',     label: 'Professores' },
    { href: '/dashboard/alunos',      icon: 'ti-users',          label: 'Alunos' },
    { href: '/dashboard/chat',        icon: 'ti-message-circle', label: 'Mensagens' },
    { href: '/dashboard/radar',       icon: 'ti-radar',          label: 'Radar' },
    {
      icon: 'ti-settings', label: 'Configurações',
      children: [
        { href: '/dashboard/escola',      icon: 'ti-building',       label: 'Escola' },
        { href: '/dashboard/disciplinas', icon: 'ti-book',           label: 'Disciplinas' },
        { href: '/dashboard/setores',     icon: 'ti-layout-sidebar', label: 'Setores' },
        { href: '/dashboard/assinatura',  icon: 'ti-credit-card',    label: 'Assinatura' },
      ],
    },
  ],
  coordenador: [
    { href: '/dashboard',             icon: 'ti-home',           label: 'Início' },
    { href: '/dashboard/turmas',      icon: 'ti-school',         label: 'Turmas' },
    { href: '/dashboard/professores', icon: 'ti-chalkboard',     label: 'Professores' },
    { href: '/dashboard/alunos',      icon: 'ti-users',          label: 'Alunos' },
    { href: '/dashboard/chat',        icon: 'ti-message-circle', label: 'Mensagens' },
    { href: '/dashboard/radar',       icon: 'ti-radar',          label: 'Radar' },
  ],
  professor: [
    { href: '/dashboard',             icon: 'ti-home',           label: 'Início' },
    { href: '/dashboard/chat',        icon: 'ti-message-circle', label: 'Mensagens' },
    { href: '/dashboard/turmas',      icon: 'ti-users',          label: 'Minhas turmas' },
    { href: '/dashboard/chamada',     icon: 'ti-list-check',     label: 'Chamada' },
    { href: '/dashboard/atividades',  icon: 'ti-checklist',      label: 'Atividades' },
  ],
  secretaria: [
    { href: '/dashboard',             icon: 'ti-home',           label: 'Início' },
    { href: '/dashboard/chat',        icon: 'ti-message-circle', label: 'Mensagens' },
    { href: '/dashboard/alunos',      icon: 'ti-users',          label: 'Alunos' },
    { href: '/dashboard/comunicados', icon: 'ti-speakerphone',   label: 'Comunicados' },
    { href: '/dashboard/documentos',  icon: 'ti-file-text',      label: 'Documentos' },
  ],
  porteiro: [
    { href: '/dashboard',             icon: 'ti-home',           label: 'Início' },
    { href: '/dashboard/qrcode',      icon: 'ti-qrcode',         label: 'Validar QR Code' },
  ],
  aluno: [
    { href: '/dashboard',             icon: 'ti-home',           label: 'Início' },
    { href: '/dashboard/chat',        icon: 'ti-message-circle', label: 'Mensagens' },
    { href: '/dashboard/atividades',  icon: 'ti-checklist',      label: 'Atividades' },
    { href: '/dashboard/materiais',   icon: 'ti-book',           label: 'Materiais' },
  ],
  responsavel: [
    { href: '/dashboard',             icon: 'ti-home',           label: 'Início' },
    { href: '/dashboard/chat',        icon: 'ti-message-circle', label: 'Mensagens' },
    { href: '/dashboard/filho',       icon: 'ti-user',           label: 'Meu filho' },
  ],
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = createClient()
  const admin   = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  // Busca TODOS os perfis do usuário (multi-escola) via admin para não depender de RLS
  const { data: todosOsPerfis } = await admin
    .from('perfis')
    .select('escola_id, perfil, nome, ativo, escola:escolas(id, nome, logo_url, plano, status_assinatura, trial_fim)')
    .eq('auth_user_id', user.id)
    .eq('ativo', true)
    .order('criado_em', { ascending: true })

  if (!todosOsPerfis?.length) redirect('/onboarding')

  // Determina a escola ativa pelo cookie (multi-escola) ou usa a primeira
  const cookieStore = cookies()
  const escolaSelecionada = cookieStore.get('escola_selecionada')?.value
  const perfilAtual = todosOsPerfis.find(p => p.escola_id === escolaSelecionada) ?? todosOsPerfis[0]

  const menu   = MENUS[perfilAtual.perfil] || MENUS.aluno
  const escola = (perfilAtual as any).escola

  const escolas = todosOsPerfis.map(p => ({
    id:   p.escola_id,
    nome: (p.escola as any)?.nome ?? 'Escola',
  }))

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar menu={menu} perfil={perfilAtual} escola={escola} escolas={escolas} />
      <main className="main-content flex-1">
        {children}
      </main>
    </div>
  )
}
