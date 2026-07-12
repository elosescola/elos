import { cn } from '@/lib/utils'

const VARIANTES = {
  green:  'bg-elos-50 text-elos-600',
  coral:  'bg-red-50 text-red-600',
  amber:  'bg-amber-50 text-amber-700',
  blue:   'bg-blue-50 text-blue-600',
  purple: 'bg-purple-50 text-purple-600',
  gray:   'bg-gray-100 text-gray-600',
} as const

export type BadgeVariant = keyof typeof VARIANTES

interface BadgeProps {
  variant?: BadgeVariant
  children: React.ReactNode
  className?: string
}

export function Badge({ variant = 'gray', children, className }: BadgeProps) {
  return (
    <span className={cn('badge', VARIANTES[variant], className)}>
      {children}
    </span>
  )
}
