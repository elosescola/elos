import Link from 'next/link'
import { logout } from '@/modules/auth/actions'
import { EscolaSwitcher } from './escola-switcher'
import { SidebarGroup } from './sidebar-group'

export interface SubMenuItem {
  href: string
  icon: string
  label: string
}

export interface MenuItem {
  icon: string
  label: string
  href?: string
  children?: SubMenuItem[]
}

interface SidebarProps {
  menu: MenuItem[]
  perfil: { nome: string; perfil: string }
  escola?: { id?: string; nome?: string; logo_url?: string; status_assinatura?: string; trial_fim?: string | null } | null
  escolas?: { id: string; nome: string }[]
}

export function Sidebar({ menu, perfil, escola, escolas }: SidebarProps) {
  const mostrarSeletor = escolas && escolas.length > 1 && escola?.id
  const diasTrial = escola?.trial_fim
    ? Math.max(0, Math.ceil((new Date(escola.trial_fim).getTime() - Date.now()) / 86400000))
    : 0
  const trialExpirado = escola?.status_assinatura === 'trial' && diasTrial === 0

  return (
    <aside className="sidebar">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-gray-100">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <svg width="42" height="22" viewBox="5 15 42 22" fill="none">
            <circle cx="16" cy="26" r="9" stroke="#0F6E56" strokeWidth="3.5" fill="none"/>
            <circle cx="26" cy="26" r="9" stroke="#1D9E75" strokeWidth="3.5" fill="none"/>
            <circle cx="36" cy="26" r="9" stroke="#5DCAA5" strokeWidth="3.5" fill="none"/>
          </svg>
          <span className="text-xl font-medium text-elos-600 tracking-tight">elos</span>
        </Link>
        {escola?.nome && !mostrarSeletor && (
          <p className="text-xs text-gray-400 mt-1.5 truncate">{escola.nome}</p>
        )}
      </div>

      {/* Seletor de escola (apenas quando o usuário pertence a múltiplas escolas) */}
      {mostrarSeletor && (
        <EscolaSwitcher escolas={escolas!} escolaAtualId={escola!.id!} />
      )}

      {/* Menu */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {menu.map(item =>
          item.children ? (
            <SidebarGroup
              key={item.label}
              icon={item.icon}
              label={item.label}
              items={item.children}
            />
          ) : (
            <Link
              key={item.href}
              href={item.href!}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-600
                         hover:bg-elos-50 hover:text-elos-600 transition-all group"
            >
              <i className={`ti ${item.icon} text-lg`} aria-hidden="true" />
              {item.label}
            </Link>
          )
        )}
      </nav>

      {/* Footer */}
      <div className="px-3 py-4 border-t border-gray-100 space-y-1">
        {escola?.status_assinatura === 'trial' && (
          <Link
            href="/dashboard/assinatura"
            className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium ${
              trialExpirado
                ? 'bg-[#FDF0EB] text-[#C4633F]'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            <i className={`ti ${trialExpirado ? 'ti-alert-circle' : 'ti-clock'}`} aria-hidden="true" />
            {trialExpirado
              ? 'Período de teste expirou'
              : `Teste: ${diasTrial} ${diasTrial === 1 ? 'dia restante' : 'dias restantes'}`}
          </Link>
        )}

        <div className="flex items-center gap-3 px-3 py-2">
          <div className="w-8 h-8 rounded-full bg-elos-50 flex items-center justify-center text-xs font-medium text-elos-600 flex-shrink-0">
            {perfil.nome.split(' ').filter(Boolean).filter(n => !['da','de','do','dos','das'].includes(n.toLowerCase())).map(n => n[0]).join('').slice(0, 2).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-gray-900 truncate">{perfil.nome}</p>
            <p className="text-xs text-gray-400 capitalize">{perfil.perfil}</p>
          </div>
        </div>

        <form action={logout}>
          <button
            type="submit"
            className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm text-gray-600
                       hover:bg-elos-50 hover:text-elos-600 transition-all"
          >
            <i className="ti ti-logout text-lg" aria-hidden="true" />
            Sair
          </button>
        </form>
      </div>
    </aside>
  )
}
