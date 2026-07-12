'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { validarCnpj } from '@/lib/masks'
import { uploadFoto } from '@/modules/pessoas/helpers'
import { TURNOS_ESCOLA_CONFIG, SEGMENTOS_EDUCACIONAIS } from '@/lib/constants'
import { buscarPerfilUsuario } from '@/modules/escola/profile'

async function getEscolaId(userId: string) {
  const admin = createAdminClient()
  const perfil = await buscarPerfilUsuario(admin, userId)
  return perfil?.escola_id as string | undefined
}

// ── Dados da escola ───────────────────────────────────────────────────────────

export async function listarEscolaDados() {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return null

  const [{ data: escola }, { data: documentos }] = await Promise.all([
    admin.from('escolas')
      .select(`
        id, nome, email, telefone, cnpj, logo_url, slug,
        plano, status_assinatura, trial_fim,
        segmentos, turnos, endereco, instagram_url, site_url
      `)
      .eq('id', escolaId)
      .single(),

    admin.from('escola_documentos')
      .select('id, nome, tipo_arquivo, tamanho_bytes, interno, segmentos, criado_em')
      .eq('escola_id', escolaId)
      .order('criado_em', { ascending: false }),
  ])

  return {
    escola,
    documentos: (documentos ?? []) as {
      id: string; nome: string; tipo_arquivo: string | null
      tamanho_bytes: number | null; interno: boolean
      segmentos: string[]; criado_em: string
    }[],
  }
}

export async function editarEscolaDados(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const nome     = (fd.get('nome') as string)?.trim()
  const email    = (fd.get('email') as string)?.trim()
  const telefone = (fd.get('telefone') as string)?.trim() || null
  const cnpj     = (fd.get('cnpj') as string)?.trim() || null

  if (!nome || !email) return { error: 'Nome e e-mail são obrigatórios' }
  if (cnpj && !validarCnpj(cnpj)) return { error: 'CNPJ inválido' }

  const segmentos = fd.getAll('segmentos') as string[]

  const turnos: { segmento: string; slug: string; hora_inicio: string; hora_fim: string }[] = []
  for (const segmento of segmentos) {
    // Chave de campo usa o índice (ASCII-safe) em vez do nome do segmento
    // acentuado, que não sobrevive intacto na serialização de FormData das
    // Server Actions.
    const segIdx = SEGMENTOS_EDUCACIONAIS.indexOf(segmento as typeof SEGMENTOS_EDUCACIONAIS[number])
    let temTurno = false
    for (const t of TURNOS_ESCOLA_CONFIG) {
      const chave = `${segIdx}__${t.slug}`
      if (fd.get(`turno_ativo_${chave}`) !== 'on') continue
      const hora_inicio = (fd.get(`turno_inicio_${chave}`) as string) || ''
      const hora_fim     = (fd.get(`turno_fim_${chave}`) as string) || ''
      if (!hora_inicio || !hora_fim) {
        return { error: `Informe horário de início e fim para o turno ${t.label} (${segmento}).` }
      }
      turnos.push({ segmento, slug: t.slug, hora_inicio, hora_fim })
      temTurno = true
    }
    if (!temTurno) {
      return { error: `Informe ao menos um turno de atendimento para o segmento ${segmento}.` }
    }
  }

  const endereco = {
    rua:    (fd.get('rua') as string)?.trim() || undefined,
    numero: (fd.get('numero') as string)?.trim() || undefined,
    bairro: (fd.get('bairro') as string)?.trim() || undefined,
    cidade: (fd.get('cidade') as string)?.trim() || undefined,
    estado: (fd.get('estado') as string)?.trim() || undefined,
    cep:    (fd.get('cep') as string)?.trim() || undefined,
  }
  const enderecoLimpo = Object.fromEntries(
    Object.entries(endereco).filter(([, v]) => v !== undefined)
  )

  const instagram_url = (fd.get('instagram_url') as string)?.trim() || null
  const site_url      = (fd.get('site_url') as string)?.trim() || null

  const updates: Record<string, unknown> = {
    nome, email, telefone, cnpj,
    segmentos,
    turnos,
    endereco: Object.keys(enderecoLimpo).length ? enderecoLimpo : null,
    instagram_url,
    site_url,
  }

  const logo = await uploadFoto(admin, fd.get('logo') as File | null, `escolas/${escolaId}`)
  if (logo?.error) return { error: logo.error }
  if (logo?.url) updates.logo_url = logo.url

  const { error } = await admin.from('escolas').update(updates).eq('id', escolaId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/escola')
  return { success: true }
}

// ── Documentos ────────────────────────────────────────────────────────────────

export async function enviarDocumento(fd: FormData) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const arquivo = fd.get('arquivo') as File | null
  if (!arquivo || arquivo.size === 0) return { error: 'Arquivo obrigatório' }
  if (arquivo.size > 10 * 1024 * 1024) return { error: 'Arquivo muito grande (máx. 10 MB)' }

  const nome    = ((fd.get('nome') as string)?.trim()) || arquivo.name
  const interno = fd.get('interno') === 'true'
  const segmentos = interno ? [] : (fd.getAll('segmentos') as string[])

  const ext         = arquivo.name.includes('.') ? arquivo.name.split('.').pop()!.toLowerCase() : ''
  const docId       = crypto.randomUUID()
  const storagePath = `${escolaId}/${docId}${ext ? `.${ext}` : ''}`

  const buffer = Buffer.from(await arquivo.arrayBuffer())
  const { error: uploadError } = await admin.storage
    .from('escola-docs')
    .upload(storagePath, buffer, { contentType: arquivo.type || 'application/octet-stream', upsert: false })

  if (uploadError) return { error: `Erro no upload: ${uploadError.message}` }

  const { error: dbError } = await admin.from('escola_documentos').insert({
    id: docId,
    escola_id:    escolaId,
    nome,
    storage_path: storagePath,
    tipo_arquivo: ext.toUpperCase() || null,
    tamanho_bytes: arquivo.size,
    interno,
    segmentos,
    criado_por: user.id,
  })

  if (dbError) {
    await admin.storage.from('escola-docs').remove([storagePath])
    return { error: dbError.message }
  }

  revalidatePath('/dashboard/escola')
  return { success: true }
}

export async function gerarLinkDownload(id: string) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const { data: doc } = await admin.from('escola_documentos')
    .select('storage_path')
    .eq('id', id)
    .eq('escola_id', escolaId)
    .single()

  if (!doc) return { error: 'Documento não encontrado' }

  const { data: signed } = await admin.storage
    .from('escola-docs')
    .createSignedUrl(doc.storage_path, 3600)

  return { url: signed?.signedUrl ?? null }
}

export async function excluirDocumento(id: string) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const { data: doc } = await admin.from('escola_documentos')
    .select('storage_path')
    .eq('id', id)
    .eq('escola_id', escolaId)
    .single()

  if (!doc) return { error: 'Documento não encontrado' }

  await admin.storage.from('escola-docs').remove([doc.storage_path])
  await admin.from('escola_documentos').delete().eq('id', id).eq('escola_id', escolaId)

  revalidatePath('/dashboard/escola')
  return { success: true }
}
