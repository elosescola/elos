// Helpers compartilhados entre professores, setores (colaboradores) e alunos.
// Não é um arquivo 'use server' — apenas funções internas usadas pelas actions.

import type { SupabaseClient } from '@supabase/supabase-js'

const FOTO_MAX_BYTES = 5 * 1024 * 1024
const FOTO_TIPOS = ['image/jpeg', 'image/png', 'image/webp']

/**
 * Faz upload de uma foto para o bucket público 'avatares' e retorna a URL
 * pública. Retorna null se o campo veio vazio; lança string de erro em falha.
 */
export async function uploadFoto(
  admin: SupabaseClient,
  file: File | null,
  prefix: string
): Promise<{ url?: string; error?: string } | null> {
  if (!file || file.size === 0) return null
  if (!FOTO_TIPOS.includes(file.type)) return { error: 'Foto deve ser JPG, PNG ou WebP.' }
  if (file.size > FOTO_MAX_BYTES) return { error: 'Foto deve ter no máximo 5MB.' }

  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${prefix}/${crypto.randomUUID()}.${ext}`
  const buffer = Buffer.from(await file.arrayBuffer())

  const { error } = await admin.storage
    .from('avatares')
    .upload(path, buffer, { contentType: file.type, upsert: false })

  if (error) return { error: `Erro no upload da foto: ${error.message}` }

  const { data } = admin.storage.from('avatares').getPublicUrl(path)
  return { url: data.publicUrl }
}

const ANEXO_MAX_BYTES = 10 * 1024 * 1024
const ANEXO_TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

/**
 * Faz upload de um anexo (receita/laudo) para o bucket privado
 * 'medicamentos-anexos'. Retorna o caminho no storage (não a URL — o bucket
 * é privado, a leitura é feita via URL assinada). Retorna null se o campo
 * veio vazio; lança string de erro em falha.
 */
export async function uploadAnexoMedicamento(
  admin: SupabaseClient,
  file: File | null,
  prefix: string
): Promise<{ path?: string; nome?: string; tipo?: string; error?: string } | null> {
  if (!file || file.size === 0) return null
  if (!ANEXO_TIPOS.includes(file.type)) return { error: 'Anexo deve ser JPG, PNG, WebP ou PDF.' }
  if (file.size > ANEXO_MAX_BYTES) return { error: 'Anexo deve ter no máximo 10MB.' }

  const ext = file.type === 'application/pdf' ? 'pdf'
    : file.type === 'image/png' ? 'png'
    : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${prefix}/${crypto.randomUUID()}.${ext}`
  const buffer = Buffer.from(await file.arrayBuffer())

  const { error } = await admin.storage
    .from('medicamentos-anexos')
    .upload(path, buffer, { contentType: file.type, upsert: false })

  if (error) return { error: `Erro no upload do anexo: ${error.message}` }

  return { path, nome: file.name, tipo: file.type }
}

/**
 * Regras de admissão/desligamento (professores e colaboradores):
 * - data_desligamento preenchida → status_registro 'cancelado' + situação inativa
 * - data_desligamento removida   → restaura o status a partir do estado do convite
 *
 * Retorna os campos a aplicar em perfis.
 */
export async function aplicarDesligamento(
  admin: SupabaseClient,
  perfil: { id: string; escola_id: string; email: string },
  fd: FormData
): Promise<Record<string, unknown>> {
  const updates: Record<string, unknown> = {}

  if (fd.has('data_admissao')) {
    updates.data_admissao = (fd.get('data_admissao') as string) || null
  }

  if (!fd.has('data_desligamento')) return updates

  const desligamento = (fd.get('data_desligamento') as string) || null
  updates.data_desligamento = desligamento

  if (desligamento) {
    updates.status_registro = 'cancelado'
    updates.ativo = false
    return updates
  }

  // Desligamento removido: recalcular status a partir dos convites
  const { data: convite } = await admin
    .from('convites')
    .select('status, enviado')
    .eq('email', perfil.email)
    .eq('escola_id', perfil.escola_id)
    .order('criado_em', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (convite?.status === 'aceito') updates.status_registro = 'habilitado'
  else if (convite && convite.enviado) updates.status_registro = 'convidado'
  else updates.status_registro = 'registrado'
  updates.ativo = true

  return updates
}
