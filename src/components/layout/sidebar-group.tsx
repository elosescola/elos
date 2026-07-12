'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

interface SubItem {
  href: string
  icon: string
  label: string
}

interface SidebarGroupProps {
  icon: string
  label: string
  items: SubItem[]
}

export function SidebarGroup({ icon, label, items }: SidebarGroupProps) {
  const pathname = usePathname()
  const isActive = items.some(c => pathname.startsWith(c.href))
  const [open, setOpen] = useState(isActive)

  useEffect(() => {
    if (isActive) setOpen(true)
  }, [isActive])

  return (
    <div>
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-600
                   hover:bg-elos-50 hover:text-elos-600 transition-all"
      >
        <i className={`ti ${icon} text-lg`} aria-hidden="true" />
        <span className="flex-1 text-left">{label}</span>
        <i className={`ti ${open ? 'ti-chevron-up' : 'ti-chevron-down'} text-xs text-gray-400`} aria-hidden="true" />
      </button>
      {open && (
        <div className="mt-0.5 ml-3 pl-3 border-l border-gray-100 space-y-0.5">
          {items.map(item => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-all
                ${pathname.startsWith(item.href)
                  ? 'text-elos-600 bg-elos-50'
                  : 'text-gray-500 hover:bg-elos-50 hover:text-elos-600'}`}
            >
              <i className={`ti ${item.icon} text-base`} aria-hidden="true" />
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
