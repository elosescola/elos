import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Gera um slug URL-safe a partir do nome da escola.
 * Sufixo de timestamp em base36 garante unicidade sem consulta ao banco.
 */
export function gerarSlugEscola(nome: string): string {
  return nome
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim()
    .concat('-', Date.now().toString(36))
}

/**
 * Verifica se um convite está dentro do prazo e com status correto.
 */
export function conviteEstaValido(convite: {
  status: string
  expira_em: string
}): boolean {
  if (convite.status !== 'pendente') return false
  return new Date(convite.expira_em) > new Date()
}

/**
 * Iniciais do nome para avatar (máximo 2 letras).
 */
const PREPOSICOES = new Set(['da', 'de', 'do', 'das', 'dos', 'e'])

export function iniciaisNome(nome: string): string {
  return nome
    .trim()
    .split(/\s+/)
    .filter(n => n.length > 0 && !PREPOSICOES.has(n.toLowerCase()))
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

/**
 * Indica se a disciplina está vigente em um dado ano letivo (por sobreposição
 * de calendário), considerando seus períodos de vigência. Sem períodos
 * definidos, a disciplina vigora sempre.
 */
export function disciplinaVigenteNoAno(
  periodos: { inicio: string; fim: string | null }[] | null | undefined,
  ano: number
): boolean {
  if (!periodos || periodos.length === 0) return true
  const inicioAno = `${ano}-01-01`
  const fimAno = `${ano}-12-31`
  return periodos.some(p => p.inicio <= fimAno && (!p.fim || p.fim >= inicioAno))
}
