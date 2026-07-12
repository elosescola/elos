// Pure utility functions for the chat module — no Next.js, no Supabase.

export function iconeArquivo(mime?: string, nome?: string): string {
  const ext = nome?.split('.').pop()?.toLowerCase() ?? ''
  if (mime?.startsWith('image/') || ['jpg','jpeg','png','gif','webp'].includes(ext)) return 'ti-photo'
  if (mime === 'application/pdf' || ext === 'pdf')                                   return 'ti-file-type-pdf'
  if (mime?.includes('word') || ['doc','docx'].includes(ext))                        return 'ti-file-type-doc'
  if (mime?.includes('excel') || ['xls','xlsx'].includes(ext))                       return 'ti-file-type-xls'
  if (mime?.startsWith('video/') || ['mp4','mov','webm'].includes(ext))              return 'ti-video'
  return 'ti-paperclip'
}

export function formatarTamanho(bytes?: number): string {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export type MsgPreviewInput = {
  tipo: string
  conteudo?: string
} | null

export function previewMsg(msg: MsgPreviewInput): string {
  if (!msg) return 'Nenhuma mensagem'
  const LABELS: Record<string, string> = {
    atividade: '📋 Atividade',
    comunicado: '📢 Comunicado',
    arquivo: '📎 Arquivo',
    documento: '📄 Documento',
    sistema: 'Mensagem do sistema',
    cardapio: '🍽 Cardápio',
  }
  return LABELS[msg.tipo] ?? msg.conteudo ?? '...'
}

export function formatHora(iso: string): string {
  const d = new Date(iso)
  const hoje = new Date()
  if (d.toDateString() === hoje.toDateString())
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

export const CAT_COR: Record<string, string> = {
  prova:    '#F0997B',
  tarefa:   '#85B7EB',
  trabalho: '#1D9E75',
  material: '#9FE1CB',
}

export const CAT_LABEL: Record<string, string> = {
  prova:    'Prova',
  tarefa:   'Tarefa',
  trabalho: 'Trabalho',
  material: 'Material',
}

export const DOC_CAT_LABEL: Record<string, string> = {
  circular:    'Circular',
  declaracao:  'Declaração',
  contrato:    'Contrato',
  relatorio:   'Relatório',
  cardapio:    'Cardápio',
  calendario:  'Calendário',
  regulamento: 'Regulamento',
  outros:      'Outros',
}

export const DOC_CAT_ICON: Record<string, string> = {
  circular:    'ti-mail',
  declaracao:  'ti-certificate',
  contrato:    'ti-file-description',
  relatorio:   'ti-chart-bar',
  cardapio:    'ti-chef-hat',
  calendario:  'ti-calendar-event',
  regulamento: 'ti-book',
  outros:      'ti-file',
}
