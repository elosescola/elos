'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import type { EnviarMensagemDTO, CriarAtividadeDTO, EnviarDocumentoDTO, AlvoTransmissao, AlunoChat, ResponsavelChat } from '@/domain/types'
import { criarPerfilDeConvite } from '@/modules/convites/actions'

// ── Pesquisar mensagens por texto ─────────────────────────────────────────────
export async function pesquisarMensagens(canalId: string, query: string) {
  if (!query.trim()) return []
  const supabase = createClient()
  const { data } = await supabase
    .from('mensagens')
    .select('id, tipo, conteudo, payload, criado_em, autor:perfis(nome)')
    .eq('canal_id', canalId)
    .eq('deletada', false)
    .ilike('conteudo', `%${query.trim()}%`)
    .order('criado_em', { ascending: false })
    .limit(50)
  return data || []
}

// ── Listar categorias de anexo ────────────────────────────────────────────────
export async function listarCategoriasAnexo() {
  const supabase = createClient()
  const { data } = await supabase
    .from('categorias_anexo')
    .select('id, slug, nome, icone, is_sistema')
    .eq('ativo', true)
    .order('is_sistema', { ascending: false })
    .order('nome')
  return data || []
}

// ── Enviar anexo (arquivo real) ───────────────────────────────────────────────
// Recebe FormData: arquivo (File), canal_id, categoria_id?, descricao?
export async function enviarAnexo(formData: FormData) {
  const supabase = createClient()
  const admin   = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: perfil } = await supabase
    .from('perfis').select('id, escola_id').eq('id', user.id).single()
  if (!perfil) return { error: 'Perfil não encontrado' }

  const canalId     = formData.get('canal_id') as string
  const categoriaId = (formData.get('categoria_id') as string) || null
  const descricao   = (formData.get('descricao') as string)?.trim() || null
  const arquivo     = formData.get('arquivo') as File
  const destinatarioRaw = (formData.get('destinatario') as string) || 'ambos'
  const destinatario = ['aluno', 'responsavel', 'ambos'].includes(destinatarioRaw)
    ? destinatarioRaw as 'aluno' | 'responsavel' | 'ambos'
    : 'ambos'

  if (!canalId)              return { error: 'Canal não informado' }
  if (!arquivo?.size)        return { error: 'Nenhum arquivo selecionado' }
  if (arquivo.size > 52428800) return { error: 'Arquivo muito grande (máx. 50 MB)' }

  // Busca nome da categoria para guardar no payload
  let categoriaNome: string | null = null
  let categoriaIcone: string | null = null
  if (categoriaId) {
    const { data: cat } = await supabase
      .from('categorias_anexo').select('nome, icone').eq('id', categoriaId).single()
    categoriaNome  = cat?.nome ?? null
    categoriaIcone = cat?.icone ?? null
  }

  // Upload para storage
  const ext  = arquivo.name.split('.').pop()?.toLowerCase() || 'bin'
  const path = `${perfil.escola_id}/${canalId}/${crypto.randomUUID()}.${ext}`
  const { error: uploadErr } = await admin.storage
    .from('chat-anexos')
    .upload(path, Buffer.from(await arquivo.arrayBuffer()), { contentType: arquivo.type })

  if (uploadErr) return { error: uploadErr.message }

  // Cria mensagem
  const anexoPayload = {
    id: crypto.randomUUID(),
    nome: arquivo.name,
    tipo: 'arquivo' as const,
    url: path,
    ...(categoriaId    ? { categoria_id: categoriaId }     : {}),
    ...(categoriaNome  ? { categoria_nome: categoriaNome } : {}),
    ...(categoriaIcone ? { categoria_icone: categoriaIcone } : {}),
    ...(descricao      ? { descricao }                     : {}),
  }

  const { data: msg, error: msgErr } = await supabase.from('mensagens').insert({
    canal_id:    canalId,
    escola_id:   perfil.escola_id,
    autor_id:    user.id,
    autor_tipo:  'humano',
    tipo:        'arquivo',
    conteudo:    descricao || arquivo.name,
    payload:     {},
    destinatario,
    anexos:      [anexoPayload],
  }).select().single()

  if (msgErr) return { error: msgErr.message }

  // Cria registro de mensagem_anexos para busca futura
  await admin.from('mensagem_anexos').insert({
    mensagem_id:   msg.id,
    canal_id:      canalId,
    escola_id:     perfil.escola_id,
    remetente_id:  user.id,
    categoria_id:  categoriaId,
    descricao,
    nome_arquivo:  arquivo.name,
    storage_path:  path,
    tipo_mime:     arquivo.type,
    tamanho_bytes: arquivo.size,
  })

  revalidatePath(`/dashboard/chat/${canalId}`)
  return { success: true, mensagem: msg }
}

// ── Gerar URL assinada para download de anexo ─────────────────────────────────
export async function gerarUrlAnexo(storagePath: string): Promise<string | null> {
  const admin = createAdminClient()
  const { data } = await admin.storage
    .from('chat-anexos')
    .createSignedUrl(storagePath, 3600)
  return data?.signedUrl ?? null
}

// ── Listar anexos de um canal com filtros ─────────────────────────────────────
// Para transmissão: só admins veem. Para individual/grupo: todos os participantes.
export async function listarAnexosCanal(
  canalId: string,
  filtros?: { categoriaId?: string; busca?: string }
) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  // Bloqueia membros de canais de transmissão
  const [{ data: canal }, { data: participacao }] = await Promise.all([
    supabase.from('canais').select('tipo').eq('id', canalId).single(),
    supabase.from('canal_participantes')
      .select('papel').eq('canal_id', canalId).eq('usuario_id', user.id).single(),
  ])

  if (canal?.tipo === 'transmissao' && participacao?.papel !== 'admin') return []

  let query = supabase
    .from('mensagem_anexos')
    .select(`
      id, nome_arquivo, storage_path, tipo_mime, tamanho_bytes, descricao, criado_em,
      categoria:categorias_anexo(id, nome, icone, slug),
      remetente:perfis(nome, avatar_url)
    `)
    .eq('canal_id', canalId)
    .order('criado_em', { ascending: false })
    .limit(200)

  if (filtros?.categoriaId) {
    query = query.eq('categoria_id', filtros.categoriaId)
  }
  if (filtros?.busca) {
    const b = filtros.busca.trim()
    query = query.or(`descricao.ilike.%${b}%,nome_arquivo.ilike.%${b}%`)
  }

  const { data, error } = await query
  if (error) return []
  return data || []
}

// ── Encaminhar anexo para outro canal ─────────────────────────────────────────
export async function encaminharAnexo(anexoId: string, canalDestinoId: string) {
  const supabase = createClient()
  const admin   = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: perfil } = await supabase
    .from('perfis').select('id, escola_id').eq('id', user.id).single()
  if (!perfil) return { error: 'Perfil não encontrado' }

  const { data: anexo } = await supabase
    .from('mensagem_anexos')
    .select('*, categoria:categorias_anexo(id, nome, icone)')
    .eq('id', anexoId)
    .single()

  if (!anexo) return { error: 'Anexo não encontrado' }

  const { data: msg, error: msgErr } = await supabase.from('mensagens').insert({
    canal_id:    canalDestinoId,
    escola_id:   perfil.escola_id,
    autor_id:    user.id,
    autor_tipo:  'humano',
    tipo:        'arquivo',
    conteudo:    anexo.descricao || anexo.nome_arquivo,
    payload:     {},
    destinatario: 'ambos',
    anexos: [{
      id:              crypto.randomUUID(),
      nome:            anexo.nome_arquivo,
      tipo:            'arquivo',
      url:             anexo.storage_path,
      ...(anexo.categoria_id ? {
        categoria_id:    anexo.categoria_id,
        categoria_nome:  (anexo.categoria as any)?.nome,
        categoria_icone: (anexo.categoria as any)?.icone,
      } : {}),
      ...(anexo.descricao ? { descricao: anexo.descricao } : {}),
    }],
  }).select().single()

  if (msgErr) return { error: msgErr.message }

  await admin.from('mensagem_anexos').insert({
    mensagem_id:   msg.id,
    canal_id:      canalDestinoId,
    escola_id:     perfil.escola_id,
    remetente_id:  user.id,
    categoria_id:  anexo.categoria_id,
    descricao:     anexo.descricao,
    nome_arquivo:  anexo.nome_arquivo,
    storage_path:  anexo.storage_path,
    tipo_mime:     anexo.tipo_mime,
    tamanho_bytes: anexo.tamanho_bytes,
  })

  revalidatePath(`/dashboard/chat/${canalDestinoId}`)
  return { success: true }
}

// ── Canais disponíveis para encaminhar (onde o usuário pode postar) ───────────
export async function listarCanaisParaEncaminhar(excluirCanalId?: string) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data } = await supabase
    .from('canal_participantes')
    .select('canal_id, papel, canal:canais(id, nome, tipo, setor)')
    .eq('usuario_id', user.id)
    .eq('ativo', true)

  return (data || [])
    .filter(cp => {
      if (!cp.canal) return false
      if ((cp.canal as any).id === excluirCanalId) return false
      // só pode encaminhar a transmissão se for admin nela
      if ((cp.canal as any).tipo === 'transmissao' && cp.papel !== 'admin') return false
      return true
    })
    .map(cp => ({ ...(cp.canal as any), papel: cp.papel }))
}

// ── Listar canais do usuário ───────────────────────────────────────────────────
// Usa a função SQL listar_canais_usuario() (migration 018) que resolve tudo
// em uma única query, substituindo o padrão N×2 queries anterior.
export async function listarMeusCanais() {
  const supabase = createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data } = await supabase.rpc('listar_canais_usuario', { p_usuario_id: user.id })
  if (!data) return []

  return (data as any[]).map(row => ({
    id:           row.id,
    tipo:         row.tipo,
    setor:        row.setor,
    nome:         row.nome,
    descricao:    row.descricao,
    ia_ativa:     row.ia_ativa,
    turma_id:     row.turma_id,
    disciplina_id: row.disciplina_id,
    turma:        row.turma_nome ? { nome: row.turma_nome, serie: row.turma_serie } : null,
    disciplina:   row.disciplina_nome ? { nome: row.disciplina_nome } : null,
    ultima_mensagem: row.ultima_msg_criado_em ? {
      conteudo:   row.ultima_msg_conteudo,
      tipo:       row.ultima_msg_tipo,
      criado_em:  row.ultima_msg_criado_em,
      autor_tipo: row.ultima_msg_autor_tipo,
    } : null,
    nao_lidas: Number(row.nao_lidas),
  }))
}

// ── Buscar mensagens de um canal ──────────────────────────────────────────────
// Retorna as 50 mensagens mais recentes (ou as 50 anteriores ao cursor `antes`),
// ordenadas de forma crescente para exibição (mais antigas no topo).
// `temMais` indica se existe histórico ainda mais antigo.
export async function buscarMensagens(canalId: string, antes?: string) {
  const supabase = createClient()

  let query = supabase
    .from('mensagens')
    .select('*, autor:perfis(nome, avatar_url, perfil)')
    .eq('canal_id', canalId)
    .eq('deletada', false)
    .order('criado_em', { ascending: false })
    .limit(50)

  if (antes) {
    query = query.lt('criado_em', antes)
  }

  const { data, error } = await query
  if (error) return { mensagens: [], temMais: false }

  const mensagens = (data ?? []).reverse()
  const temMais   = (data?.length ?? 0) === 50

  const { data: { user } } = await supabase.auth.getUser()
  if (user && mensagens.length > 0) {
    const ids = mensagens.map(m => m.id)
    await supabase.from('mensagens_leituras').upsert(
      ids.map(id => ({ mensagem_id: id, usuario_id: user.id })),
      { onConflict: 'mensagem_id,usuario_id' }
    )
  }

  return { mensagens, temMais }
}

// ── Enviar mensagem ────────────────────────────────────────────────────────────
export async function enviarMensagem(dto: EnviarMensagemDTO) {
  const supabase = createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: perfil } = await supabase
    .from('perfis').select('escola_id').eq('id', user.id).single()

  if (!perfil) return { error: 'Perfil não encontrado' }

  const { data, error } = await supabase.from('mensagens').insert({
    canal_id: dto.canal_id,
    escola_id: perfil.escola_id,
    autor_id: user.id,
    autor_tipo: 'humano',
    tipo: dto.tipo,
    conteudo: dto.conteudo,
    payload: dto.payload || {},
    destinatario: dto.destinatario || 'ambos',
    anexos: dto.anexos || [],
    resposta_para: dto.resposta_para,
  }).select().single()

  if (error) return { error: error.message }

  const { data: canal } = await supabase
    .from('canais').select('ia_ativa').eq('id', dto.canal_id).single()

  if (canal?.ia_ativa && dto.tipo === 'texto' && dto.conteudo) {
    const admin = createAdminClient()
    admin.functions.invoke('resposta-ia', {
      body: {
        mensagem: dto.conteudo,
        canal_id: dto.canal_id,
        escola_id: perfil.escola_id,
        autor_id: user.id,
      },
    }).catch(console.error)
  }

  revalidatePath(`/dashboard/chat/${dto.canal_id}`)
  return { success: true, mensagem: data }
}

// ── Enviar documento categorizado ─────────────────────────────────────────────
export async function enviarDocumento(dto: EnviarDocumentoDTO) {
  const supabase = createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: perfil } = await supabase
    .from('perfis').select('escola_id').eq('id', user.id).single()
  if (!perfil) return { error: 'Perfil não encontrado' }

  const anexos = dto.url
    ? [{ id: crypto.randomUUID(), nome: dto.titulo, tipo: 'arquivo', url: dto.url }]
    : []

  const { data, error } = await supabase.from('mensagens').insert({
    canal_id: dto.canal_id,
    escola_id: perfil.escola_id,
    autor_id: user.id,
    autor_tipo: 'humano',
    tipo: 'documento',
    conteudo: dto.titulo,
    payload: {
      documento: {
        categoria: dto.categoria,
        titulo: dto.titulo,
        observacao: dto.observacao,
        url: dto.url,
      },
    },
    destinatario: dto.destinatario || 'ambos',
    anexos,
  }).select().single()

  if (error) return { error: error.message }

  revalidatePath(`/dashboard/chat/${dto.canal_id}`)
  return { success: true, mensagem: data }
}

// ── Publicar atividade via lista de transmissão ───────────────────────────────
export async function publicarAtividade(dto: CriarAtividadeDTO & { destinatario: 'aluno' | 'responsavel' | 'ambos' }) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: perfil } = await supabase
    .from('perfis').select('escola_id').eq('id', user.id).single()
  if (!perfil) return { error: 'Perfil não encontrado' }

  const { data: atividade, error: atvErr } = await admin
    .from('atividades')
    .insert({
      escola_id: perfil.escola_id,
      canal_id: dto.canal_id,
      professor_id: user.id,
      turma_id: dto.turma_id,
      disciplina_id: dto.disciplina_id,
      categoria: dto.categoria,
      titulo: dto.titulo,
      descricao: dto.descricao,
      data_evento: dto.data_evento,
      anexos: dto.anexos || [],
    })
    .select()
    .single()

  if (atvErr) return { error: atvErr.message }

  const { data: vinculos } = await admin
    .from('vinculos_aluno')
    .select('aluno_id')
    .eq('turma_id', dto.turma_id)
    .eq('ativo', true)

  if (vinculos && vinculos.length > 0 && dto.categoria !== 'material') {
    await admin.from('entregas').insert(
      vinculos.map(v => ({
        atividade_id: atividade.id,
        aluno_id: v.aluno_id,
        status: 'pendente',
      }))
    )
  }

  await admin.from('mensagens').insert({
    canal_id: dto.canal_id,
    escola_id: perfil.escola_id,
    autor_id: user.id,
    autor_tipo: 'humano',
    tipo: 'atividade',
    payload: {
      atividade: {
        id: atividade.id,
        categoria: dto.categoria,
        titulo: dto.titulo,
        disciplina: dto.disciplina_id,
        data_envio: new Date().toISOString().split('T')[0],
        data_evento: dto.data_evento,
        descricao: dto.descricao,
      },
    },
    destinatario: dto.destinatario,
    anexos: dto.anexos || [],
  })

  revalidatePath('/dashboard/chat')
  return { success: true, atividade }
}

// ── Buscar dados de um canal ──────────────────────────────────────────────────
export async function buscarCanal(id: string) {
  const supabase = createClient()
  const { data } = await supabase
    .from('canais')
    .select(`
      id, tipo, setor, nome, descricao, ia_ativa,
      turma_id, disciplina_id,
      turma:turmas(nome, serie),
      disciplina:disciplinas(nome)
    `)
    .eq('id', id)
    .single()
  return data
}

// ── Listar documentos de um canal (com filtros) ────────────────────────────────
export async function listarDocumentosCanal(
  canalId: string,
  filtros?: { categoria?: string; busca?: string; dataInicio?: string; dataFim?: string }
) {
  const supabase = createClient()

  let query = supabase
    .from('mensagens')
    .select('*, autor:perfis(nome, avatar_url, perfil)')
    .eq('canal_id', canalId)
    .eq('deletada', false)
    .in('tipo', ['comunicado', 'documento', 'arquivo'])
    .order('criado_em', { ascending: false })
    .limit(100)

  if (filtros?.dataInicio) query = query.gte('criado_em', filtros.dataInicio)
  if (filtros?.dataFim)    query = query.lte('criado_em', filtros.dataFim + 'T23:59:59')
  if (filtros?.busca)      query = query.ilike('conteudo', `%${filtros.busca}%`)

  const { data, error } = await query
  if (error) return []

  let result = data || []
  if (filtros?.categoria) {
    result = result.filter(m =>
      m.payload?.documento?.categoria === filtros.categoria ||
      m.payload?.comunicado?.categoria === filtros.categoria
    )
  }

  return result
}

// ── Contatos disponíveis para nova conversa ───────────────────────────────────
export async function listarContatosPossiveis() {
  const supabase = createClient()
  const admin    = createAdminClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { contatos: [], setores: [], turmas: [], anosLetivos: [], perfilUsuario: '' }

  const { data: meuPerfil } = await supabase
    .from('perfis').select('escola_id, perfil').eq('id', user.id).single()
  if (!meuPerfil) return { contatos: [], setores: [], turmas: [], anosLetivos: [], perfilUsuario: '' }

  const isAdmin = ['diretor', 'coordenador', 'secretaria'].includes(meuPerfil.perfil)

  // Sincronizar convites que ainda não tiveram perfil pré-criado.
  // perfil_criado=false filtra apenas os pendentes reais — após o primeiro sync
  // essa query retorna vazio e não há custo adicional.
  const { data: convitesSemPerfil } = await admin
    .from('convites')
    .select('email, nome, perfil, telefone, cpf, data_nascimento')
    .eq('escola_id', meuPerfil.escola_id)
    .eq('status', 'pendente')
    .eq('perfil_criado', false)

  if (convitesSemPerfil?.length) {
    await Promise.all(
      convitesSemPerfil.map(c => criarPerfilDeConvite({ ...c, escola_id: meuPerfil.escola_id }))
    )
  }

  const [
    { data: contatos },
    { data: setores },
    { data: turmas },
    { data: anosLetivos },
  ] = await Promise.all([
    // Retorna apenas perfis de equipe (staff). Alunos e responsáveis são
    // carregados sob demanda via buscarResponsaveisDaTurma / listarAlunosEResponsaveis.
    admin
      .from('perfis')
      .select('id, nome, avatar_url, perfil')
      .eq('escola_id', meuPerfil.escola_id)
      .neq('id', user.id)
      .neq('perfil', 'aluno')
      .neq('perfil', 'responsavel')
      .order('nome'),
    supabase
      .from('setores')
      .select('id, nome, icone, slug, canal_id')
      .eq('escola_id', meuPerfil.escola_id)
      .eq('ativo', true)
      .order('nome'),
    isAdmin
      ? supabase
          .from('turmas')
          .select('id, nome, serie, segmento, ano_letivo_id')
          .eq('escola_id', meuPerfil.escola_id)
          .eq('ativo', true)
          .order('serie')
      : Promise.resolve({ data: [] }),
    isAdmin
      ? supabase
          .from('anos_letivos')
          .select('id, ano')
          .eq('escola_id', meuPerfil.escola_id)
          .eq('ativo', true)
          .order('ano', { ascending: false })
      : Promise.resolve({ data: [] }),
  ])

  return {
    contatos: contatos || [],
    setores: setores || [],
    turmas: isAdmin ? (turmas || []) : [],
    anosLetivos: isAdmin ? (anosLetivos || []) : [],
    perfilUsuario: meuPerfil.perfil,
  }
}

// ── Criar canal individual (professor ↔ aluno, etc.) ─────────────────────────
export async function criarCanalIndividual(
  outroUsuarioId: string,
  setor: string
) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: perfil } = await supabase
    .from('perfis').select('escola_id').eq('id', user.id).single()
  if (!perfil) return { error: 'Perfil não encontrado' }

  const { data: outro } = await admin
    .from('perfis').select('nome').eq('id', outroUsuarioId).single()

  const { data: existente } = await admin.rpc('buscar_canal_individual', {
    usuario_a: user.id,
    usuario_b: outroUsuarioId,
  })

  if (existente?.[0]) return { canal_id: existente[0].canal_id }

  const { data: canal, error } = await admin.from('canais').insert({
    escola_id: perfil.escola_id,
    tipo: 'individual',
    setor: setor || 'geral',
    nome: outro?.nome || 'Conversa',
    criado_por: user.id,
  }).select().single()

  if (error) return { error: error.message }

  await admin.from('canal_participantes').insert([
    { canal_id: canal.id, usuario_id: user.id, papel: 'admin' },
    { canal_id: canal.id, usuario_id: outroUsuarioId, papel: 'admin' },
  ])

  return { canal_id: canal.id }
}

// ── Criar/reutilizar canal de transmissão de setor ────────────────────────────
// Usado pela Secretaria, Coordenação e Direção para transmitir a turmas ou à escola toda.
// escopo: 'escola' → cobre todos os usuários da escola
//         turmaId (UUID) → cobre apenas alunos + responsáveis dessa turma
export async function garantirCanalTransmissaoSetor(
  setorSlug: string,
  escopo: 'escola' | string
): Promise<{ canal_id?: string; error?: string }> {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: meuPerfil } = await supabase
    .from('perfis').select('escola_id').eq('id', user.id).single()
  if (!meuPerfil) return { error: 'Perfil não encontrado' }

  const escolaId = meuPerfil.escola_id
  const turmaId = escopo !== 'escola' ? escopo : null

  // Reutilizar canal existente
  const query = admin
    .from('canais')
    .select('id')
    .eq('escola_id', escolaId)
    .eq('tipo', 'transmissao')
    .eq('setor', setorSlug)

  const { data: existente } = turmaId
    ? await query.eq('turma_id', turmaId).maybeSingle()
    : await query.is('turma_id', null).maybeSingle()

  if (existente) return { canal_id: existente.id }

  // Montar nome do canal
  let nomeCanal = setorSlug.charAt(0).toUpperCase() + setorSlug.slice(1)
  if (turmaId) {
    const { data: turma } = await admin
      .from('turmas').select('nome, serie').eq('id', turmaId).single()
    if (turma) nomeCanal = `${nomeCanal} · ${turma.serie} ${turma.nome}`
  } else {
    nomeCanal = `${nomeCanal} · Escola toda`
  }

  // Criar canal
  const { data: canal, error: canalErr } = await admin.from('canais').insert({
    escola_id: escolaId,
    tipo: 'transmissao',
    setor: setorSlug,
    nome: nomeCanal,
    turma_id: turmaId,
    criado_por: user.id,
  }).select('id').single()

  if (canalErr) return { error: canalErr.message }

  // Membros do setor entram como admin
  const { data: setor } = await admin
    .from('setores')
    .select('id')
    .eq('escola_id', escolaId)
    .eq('slug', setorSlug)
    .maybeSingle()

  const adminIds: string[] = []

  if (setor) {
    const { data: membros } = await admin
      .from('setor_membros')
      .select('usuario_id')
      .eq('setor_id', setor.id)
      .eq('ativo', true)

    if (membros?.length) {
      adminIds.push(...membros.map(m => m.usuario_id))
      await admin.from('canal_participantes').insert(
        membros.map(m => ({
          canal_id: canal.id,
          usuario_id: m.usuario_id,
          papel: 'admin',
          ativo: true,
        }))
      )
    }
  }

  // Garantir que o criador seja admin
  if (!adminIds.includes(user.id)) {
    await admin.from('canal_participantes').upsert(
      { canal_id: canal.id, usuario_id: user.id, papel: 'admin', ativo: true },
      { onConflict: 'canal_id,usuario_id' }
    )
  }

  // Destinatários: alunos + responsáveis da turma OU toda a escola
  const adminSet = new Set(adminIds)

  if (turmaId) {
    const { data: vincAlunos } = await admin
      .from('vinculos_aluno')
      .select('aluno_id')
      .eq('turma_id', turmaId)
      .eq('ativo', true)

    if (vincAlunos?.length) {
      const alunosIds = vincAlunos.map(v => v.aluno_id)

      const { data: vincResp } = await admin
        .from('vinculos_responsavel')
        .select('responsavel_id')
        .in('aluno_id', alunosIds)

      const respIds = Array.from(new Set((vincResp || []).map(v => v.responsavel_id)))
      const destinatarios = Array.from(new Set([...alunosIds, ...respIds])).filter(id => !adminSet.has(id))

      if (destinatarios.length) {
        await admin.from('canal_participantes').upsert(
          destinatarios.map(id => ({
            canal_id: canal.id, usuario_id: id, papel: 'membro', ativo: true,
          })),
          { onConflict: 'canal_id,usuario_id' }
        )
      }
    }
  } else {
    const { data: todos } = await admin
      .from('perfis')
      .select('id')
      .eq('escola_id', escolaId)

    const membrosIds = (todos || []).map(p => p.id).filter(id => !adminSet.has(id))

    if (membrosIds.length) {
      for (let i = 0; i < membrosIds.length; i += 500) {
        await admin.from('canal_participantes').upsert(
          membrosIds.slice(i, i + 500).map(id => ({
            canal_id: canal.id, usuario_id: id, papel: 'membro', ativo: true,
          })),
          { onConflict: 'canal_id,usuario_id' }
        )
      }
    }
  }

  return { canal_id: canal.id }
}

// ── Criar grupo de conversa ───────────────────────────────────────────────────
export async function criarGrupo(nome: string, membrosIds: string[]) {
  const supabase = createClient()
  const admin   = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: meuPerfil } = await supabase
    .from('perfis').select('escola_id').eq('id', user.id).single()
  if (!meuPerfil) return { error: 'Perfil não encontrado' }

  if (!nome.trim())       return { error: 'Nome do grupo é obrigatório' }
  if (!membrosIds.length) return { error: 'Selecione pelo menos um membro' }

  const { data: canal, error } = await admin.from('canais').insert({
    escola_id:  meuPerfil.escola_id,
    tipo:       'grupo',
    setor:      'grupo',
    nome:       nome.trim(),
    criado_por: user.id,
  }).select('id').single()

  if (error) return { error: error.message }

  await admin.from('canal_participantes').insert([
    { canal_id: canal.id, usuario_id: user.id, papel: 'admin', ativo: true },
    ...membrosIds
      .filter(id => id !== user.id)
      .map(id => ({ canal_id: canal.id, usuario_id: id, papel: 'membro', ativo: true })),
  ])

  revalidatePath('/dashboard/chat')
  return { canal_id: canal.id }
}

// ── Helper: alunos + responsáveis de uma turma ────────────────────────────────
async function _destinatariosTurma(
  admin: ReturnType<typeof createAdminClient>,
  turmaId: string
): Promise<string[]> {
  const { data: vincAlunos } = await admin
    .from('vinculos_aluno').select('aluno_id').eq('turma_id', turmaId).eq('ativo', true)
  const alunosIds = (vincAlunos || []).map((v: any) => v.aluno_id as string)
  if (!alunosIds.length) return []
  const { data: vincResp } = await admin
    .from('vinculos_responsavel').select('responsavel_id').in('aluno_id', alunosIds)
  const respIds = (vincResp || []).map((v: any) => v.responsavel_id as string)
  return Array.from(new Set([...alunosIds, ...respIds]))
}

// ── Criar lista de transmissão avançada ──────────────────────────────────────
// Cria um canal de transmissão onde o criador é o único admin.
// Alvo pode ser: setor | turma | segmento | serie | membros
export async function criarTransmissaoAvancada(alvo: AlvoTransmissao) {
  const supabase = createClient()
  const admin   = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { data: meuPerfil } = await supabase
    .from('perfis').select('escola_id, perfil').eq('id', user.id).single()
  if (!meuPerfil) return { error: 'Perfil não encontrado' }

  const escolaId = meuPerfil.escola_id
  let nomeCanal  = ''
  let destinatariosIds: string[] = []

  if (alvo.tipo === 'setor') {
    const { data: setor } = await admin
      .from('setores').select('id, nome').eq('slug', alvo.setorSlug)
      .eq('escola_id', escolaId).maybeSingle()
    if (!setor) return { error: 'Setor não encontrado' }
    nomeCanal = `Transmissão → ${setor.nome}`
    const { data: membros } = await admin
      .from('setor_membros').select('usuario_id').eq('setor_id', setor.id).eq('ativo', true)
    destinatariosIds = (membros || []).map((m: any) => m.usuario_id as string)
  }

  else if (alvo.tipo === 'turma') {
    const { data: turma } = await admin
      .from('turmas').select('nome, serie').eq('id', alvo.turmaId).single()
    if (!turma) return { error: 'Turma não encontrada' }
    nomeCanal = `Transmissão → ${turma.serie} ${turma.nome}`
    destinatariosIds = await _destinatariosTurma(admin, alvo.turmaId)
  }

  else if (alvo.tipo === 'segmento') {
    nomeCanal = `Transmissão → ${alvo.segmento}`
    const { data: turmas } = await admin
      .from('turmas').select('id')
      .eq('escola_id', escolaId).eq('segmento', alvo.segmento).eq('ativo', true)
    for (const t of (turmas || [])) {
      destinatariosIds.push(...await _destinatariosTurma(admin, (t as any).id))
    }
    destinatariosIds = Array.from(new Set(destinatariosIds))
  }

  else if (alvo.tipo === 'serie') {
    let q = admin.from('turmas').select('id')
      .eq('escola_id', escolaId).eq('serie', alvo.serie).eq('ativo', true)
    if (alvo.anoLetivoId) q = q.eq('ano_letivo_id', alvo.anoLetivoId)
    const { data: turmas } = await q
    const { data: anoLetivo } = alvo.anoLetivoId
      ? await admin.from('anos_letivos').select('ano').eq('id', alvo.anoLetivoId).single()
      : { data: null }
    nomeCanal = `Transmissão → ${alvo.serie}${anoLetivo ? ` · ${(anoLetivo as any).ano}` : ''}`
    for (const t of (turmas || [])) {
      destinatariosIds.push(...await _destinatariosTurma(admin, (t as any).id))
    }
    destinatariosIds = Array.from(new Set(destinatariosIds))
  }

  else if (alvo.tipo === 'membros') {
    if (!alvo.nome.trim())       return { error: 'Nome da transmissão é obrigatório' }
    if (!alvo.membrosIds.length) return { error: 'Selecione pelo menos um destinatário' }
    nomeCanal        = alvo.nome.trim()
    destinatariosIds = alvo.membrosIds
  }

  if (!nomeCanal) return { error: 'Não foi possível determinar o nome do canal' }

  const MAPA_SETOR: Record<string, string> = {
    diretor: 'direcao', coordenador: 'coordenacao', secretaria: 'secretaria',
    professor: 'professor', biblioteca: 'biblioteca', cantina: 'cantina',
  }
  const setorCanal = MAPA_SETOR[meuPerfil.perfil] ?? 'geral'

  const { data: canal, error: canalErr } = await admin.from('canais').insert({
    escola_id:  escolaId,
    tipo:       'transmissao',
    setor:      setorCanal,
    nome:       nomeCanal,
    criado_por: user.id,
  }).select('id').single()

  if (canalErr) return { error: canalErr.message }

  await admin.from('canal_participantes').insert({
    canal_id: canal.id, usuario_id: user.id, papel: 'admin', ativo: true,
  })

  const recipients = destinatariosIds.filter(id => id !== user.id)
  for (let i = 0; i < recipients.length; i += 500) {
    await admin.from('canal_participantes').upsert(
      recipients.slice(i, i + 500).map(id => ({
        canal_id: canal.id, usuario_id: id, papel: 'membro', ativo: true,
      })),
      { onConflict: 'canal_id,usuario_id' }
    )
  }

  revalidatePath('/dashboard/chat')
  return { canal_id: canal.id }
}

// ── Listar participantes de um canal com detalhes por perfil ─────────────────
export async function listarParticipantesCanal(canalId: string) {
  const supabase = createClient()
  const admin    = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data: participantes } = await admin
    .from('canal_participantes')
    .select('usuario_id, papel')
    .eq('canal_id', canalId)
    .eq('ativo', true)

  if (!participantes?.length) return []

  const ids      = participantes.map(p => p.usuario_id)
  const papelMap = new Map(participantes.map(p => [p.usuario_id, p.papel]))

  const { data: perfis } = await admin
    .from('perfis')
    .select('id, nome, avatar_url, perfil')
    .in('id', ids)
    .order('nome')

  if (!perfis?.length) return []

  const alunoIds = perfis.filter(p => p.perfil === 'aluno').map(p => p.id)
  const respIds  = perfis.filter(p => p.perfil === 'responsavel').map(p => p.id)

  // Turma + ano letivo para alunos
  const alunoInfoMap = new Map<string, { turma_serie: string; turma_nome: string; ano?: number }>()
  if (alunoIds.length) {
    const { data: vinc } = await admin
      .from('vinculos_aluno')
      .select('aluno_id, turma:turmas(nome, serie, ano_letivo:anos_letivos(ano))')
      .in('aluno_id', alunoIds)
      .eq('ativo', true)
    for (const v of vinc || []) {
      if (!alunoInfoMap.has(v.aluno_id)) {
        const t = v.turma as any
        alunoInfoMap.set(v.aluno_id, {
          turma_serie: t?.serie ?? '',
          turma_nome:  t?.nome ?? '',
          ano:         t?.ano_letivo?.ano,
        })
      }
    }
  }

  // Filho + turma para responsáveis
  const respInfoMap = new Map<string, { filho_nome: string; turma_serie: string; turma_nome: string; ano?: number }>()
  if (respIds.length) {
    const { data: vincResp } = await admin
      .from('vinculos_responsavel')
      .select('responsavel_id, aluno_id')
      .in('responsavel_id', respIds)

    if (vincResp?.length) {
      const filhoIds = Array.from(new Set(vincResp.map(v => v.aluno_id)))
      const [{ data: filhoPerfis }, { data: filhoTurmas }] = await Promise.all([
        admin.from('perfis').select('id, nome').in('id', filhoIds),
        admin.from('vinculos_aluno')
          .select('aluno_id, turma:turmas(nome, serie, ano_letivo:anos_letivos(ano))')
          .in('aluno_id', filhoIds)
          .eq('ativo', true),
      ])

      const filhoNomeMap   = new Map((filhoPerfis || []).map(p => [p.id, p.nome]))
      const filhoTurmaMap  = new Map<string, any>()
      for (const v of filhoTurmas || []) {
        if (!filhoTurmaMap.has(v.aluno_id)) filhoTurmaMap.set(v.aluno_id, v.turma)
      }

      for (const v of vincResp) {
        if (!respInfoMap.has(v.responsavel_id)) {
          const t = filhoTurmaMap.get(v.aluno_id) as any
          respInfoMap.set(v.responsavel_id, {
            filho_nome:  filhoNomeMap.get(v.aluno_id) ?? '',
            turma_serie: t?.serie ?? '',
            turma_nome:  t?.nome ?? '',
            ano:         t?.ano_letivo?.ano,
          })
        }
      }
    }
  }

  return perfis.map(p => ({
    id:        p.id,
    nome:      p.nome,
    avatar_url: p.avatar_url as string | null,
    perfil:    p.perfil as string,
    papel:     papelMap.get(p.id) ?? 'membro',
    ...(p.perfil === 'aluno'       ? (alunoInfoMap.get(p.id) ?? {}) : {}),
    ...(p.perfil === 'responsavel' ? (respInfoMap.get(p.id)  ?? {}) : {}),
  }))
}

// ── Buscar responsáveis de uma turma específica ───────────────────────────────
// Usado pelo filtro "Pais e Resp." no modal Nova Conversa.
export async function buscarResponsaveisDaTurma(turmaId: string) {
  const admin = createAdminClient()

  const { data: vincAlunos } = await admin
    .from('vinculos_aluno')
    .select('aluno_id')
    .eq('turma_id', turmaId)
    .eq('ativo', true)

  if (!vincAlunos?.length) return []

  const alunoIds = vincAlunos.map(v => v.aluno_id)

  const { data: vincResp } = await admin
    .from('vinculos_responsavel')
    .select('responsavel_id')
    .in('aluno_id', alunoIds)

  if (!vincResp?.length) return []

  const respIds = Array.from(new Set(vincResp.map(v => v.responsavel_id)))

  const { data: perfis } = await admin
    .from('perfis')
    .select('id, nome, avatar_url, perfil')
    .in('id', respIds)
    .order('nome')

  return perfis || []
}

// ── Listar alunos e responsáveis para iniciar conversa individual ─────────────
export async function listarAlunosEResponsaveis(): Promise<{ alunos: AlunoChat[]; responsaveis: ResponsavelChat[] }> {
  const supabase = createClient()

  // Alunos ativos com turma
  const { data: vincAlunos } = await supabase
    .from('vinculos_aluno')
    .select('aluno_id, turma_id, turma:turmas(nome, serie)')
    .eq('ativo', true)

  if (!vincAlunos?.length) return { alunos: [], responsaveis: [] }

  const alunoIds = Array.from(new Set(vincAlunos.map(v => v.aluno_id)))
  const { data: perfisAlunos } = await supabase
    .from('perfis').select('id, nome, avatar_url').in('id', alunoIds)

  const perfilAlunoMap = new Map(perfisAlunos?.map(p => [p.id, p]) ?? [])

  // turma info por aluno_id (primeira ocorrência por aluno)
  const turmaMap = new Map<string, { turma_id: string; turma_nome: string; turma_serie: string }>()
  for (const v of vincAlunos) {
    if (!turmaMap.has(v.aluno_id)) {
      const t = v.turma as any
      turmaMap.set(v.aluno_id, { turma_id: v.turma_id, turma_nome: t?.nome ?? '', turma_serie: t?.serie ?? '' })
    }
  }

  const alunos: AlunoChat[] = alunoIds
    .map(id => {
      const p = perfilAlunoMap.get(id)
      const t = turmaMap.get(id)
      if (!p || !t) return null
      return { id: p.id, nome: p.nome, avatar_url: p.avatar_url ?? undefined, tipo: 'aluno' as const, ...t }
    })
    .filter(Boolean) as AlunoChat[]

  // Responsáveis com aluno vinculado
  const { data: vincResp } = await supabase
    .from('vinculos_responsavel')
    .select('responsavel_id, aluno_id')

  if (!vincResp?.length) return { alunos, responsaveis: [] }

  const respIds = Array.from(new Set(vincResp.map(v => v.responsavel_id)))
  const { data: perfisResp } = await supabase
    .from('perfis').select('id, nome, avatar_url').in('id', respIds)
  const perfilRespMap = new Map(perfisResp?.map(p => [p.id, p]) ?? [])

  const responsaveis: ResponsavelChat[] = vincResp
    .map(v => {
      const p  = perfilRespMap.get(v.responsavel_id)
      const t  = turmaMap.get(v.aluno_id)
      const pa = perfilAlunoMap.get(v.aluno_id)
      if (!p || !t || !pa) return null
      return {
        id: p.id, nome: p.nome, avatar_url: p.avatar_url ?? undefined,
        tipo: 'responsavel' as const,
        aluno_id: v.aluno_id, aluno_nome: pa.nome, ...t,
      }
    })
    .filter(Boolean) as ResponsavelChat[]

  return { alunos, responsaveis }
}
