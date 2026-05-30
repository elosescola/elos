import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { logout } from '@/lib/actions/auth'
import Link from 'next/link'
import type { PerfilUsuario } from '@/types'

// Menus por perfil
const MENUS: Record<string, { href: string; icon: string; label: string }[]> = {
  diretor: [
    { href: '/dashboard', icon: 'ti-home', label: 'Início' },
    { href: '/dashboard/escola', icon: 'ti-building-school', label: 'Escola' },
    { href: '/dashboard/usuarios', icon: 'ti-users', label: 'Usuários' },
    { href: '/dashboard/turmas', icon: 'ti-school', label: 'Turmas' },
    { href: '/dashboard/chat', icon: 'ti-message-circle', label: 'Mensagens' },
    { href: '/dashboard/radar', icon: 'ti-radar', label: 'Radar' },
    { href: '/dashboard/assinatura', icon: 'ti-credit-card', label: 'Assinatura' },
  ],
  coordenador: [
    { href: '/dashboard', icon: 'ti-home', label: 'Início' },
    { href: '/dashboard/turmas', icon: 'ti-school', label: 'Turmas' },
    { href: '/dashboard/chat', icon: 'ti-message-circle', label: 'Mensagens' },
    { href: '/dashboard/radar', icon: 'ti-radar', label: 'Radar' },
    { href: '/dashboard/usuarios', icon: 'ti-users', label: 'Usuários' },
  ],
  professor: [
    { href: '/dashboard', icon: 'ti-home', label: 'Início' },
    { href: '/dashboard/chat', icon: 'ti-message-circle', label: 'Mensagens' },
    { href: '/dashboard/turmas', icon: 'ti-users', label: 'Minhas turmas' },
    { href: '/dashboard/chamada', icon: 'ti-list-check', label: 'Chamada' },
    { href: '/dashboard/atividades', icon: 'ti-checklist', label: 'Atividades' },
  ],
  secretaria: [
    { href: '/dashboard', icon: 'ti-home', label: 'Início' },
    { href: '/dashboard/chat', icon: 'ti-message-circle', label: 'Mensagens' },
    { href: '/dashboard/usuarios', icon: 'ti-users', label: 'Usuários' },
    { href: '/dashboard/comunicados', icon: 'ti-speakerphone', label: 'Comunicados' },
    { href: '/dashboard/documentos', icon: 'ti-file-text', label: 'Documentos' },
  ],
  porteiro: [
    { href: '/dashboard', icon: 'ti-home', label: 'Início' },
    { href: '/dashboard/qrcode', icon: 'ti-qrcode', label: 'Validar QR Code' },
  ],
  aluno: [
    { href: '/dashboard', icon: 'ti-home', label: 'Início' },
    { href: '/dashboard/chat', icon: 'ti-message-circle', label: 'Mensagens' },
    { href: '/dashboard/atividades', icon: 'ti-checklist', label: 'Atividades' },
    { href: '/dashboard/materiais', icon: 'ti-book', label: 'Materiais' },
  ],
  responsavel: [
    { href: '/dashboard', icon: 'ti-home', label: 'Início' },
    { href: '/dashboard/chat', icon: 'ti-message-circle', label: 'Mensagens' },
    { href: '/dashboard/filho', icon: 'ti-user', label: 'Meu filho' },
  ],
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis')
    .select('*, escola:escolas(nome, logo_url, plano, status_assinatura)')
    .eq('id', user.id)
    .single()

  if (!perfil) redirect('/onboarding')

  const menu = MENUS[perfil.perfil] || MENUS.aluno
  const escola = (perfil as any).escola

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="sidebar">
        {/* Logo */}
        <div className="px-5 py-5 border-b border-gray-100">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <svg width="28" height="28" viewBox="0 0 52 52" fill="none">
              <circle cx="16" cy="26" r="9" stroke="#0F6E56" strokeWidth="3.5" fill="none"/>
              <circle cx="26" cy="26" r="9" stroke="#1D9E75" strokeWidth="3.5" fill="none"/>
              <circle cx="36" cy="26" r="9" stroke="#5DCAA5" strokeWidth="3.5" fill="none"/>
            </svg>
            <span className="text-xl font-medium text-elos-600 tracking-tight">elos</span>
          </Link>
          {escola && (
            <p className="text-xs text-gray-400 mt-1.5 truncate">{escola.nome}</p>
          )}
        </div>

        {/* Menu */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {menu.map(item => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-600
                         hover:bg-elos-50 hover:text-elos-600 transition-all group"
            >
              <i className={`ti ${item.icon} text-lg`} aria-hidden="true" />
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Footer do sidebar */}
        <div className="px-3 py-4 border-t border-gray-100 space-y-1">
          {/* Trial badge */}
          {escola?.status_assinatura === 'trial' && (
            <Link
              href="/dashboard/assinatura"
              className="flex items-center gap-2 px-3 py-2 bg-amber-50 text-amber-700 rounded-xl text-xs font-medium"
            >
              <i className="ti ti-clock" aria-hidden="true" />
              Período de teste ativo
            </Link>
          )}

          {/* Perfil do usuário */}
          <div className="flex items-center gap-3 px-3 py-2">
            <div className="w-8 h-8 rounded-full bg-elos-50 flex items-center justify-center text-xs font-medium text-elos-600 flex-shrink-0">
              {perfil.nome.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-gray-900 truncate">{perfil.nome}</p>
              <p className="text-xs text-gray-400 capitalize">{perfil.perfil}</p>
            </div>
            <form action={logout}>
              <button type="submit" className="text-gray-300 hover:text-gray-500" title="Sair">
                <i className="ti ti-logout text-base" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Content */}
      <main className="main-content flex-1">
        {children}
      </main>
    </div>
  )
}
