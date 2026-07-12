'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'

async function getEscolaId(userId: string) {
  const admin = createAdminClient()
  const { data } = await admin
    .from('perfis').select('escola_id').eq('id', userId).single()
  return data?.escola_id as string | undefined
}

// ── Criar matrícula + mensalidades do ano ─────────────────────────────────────
// Gera automaticamente as 12 mensalidades com vencimento no dia configurado.

export async function criarMatricula(data: {
  aluno_id: string
  ano_letivo_id: string
  turma_id?: string
  valor_cheio: number
  dia_vencimento: number
  descontos: Array<{ tipo_desconto_id: string; percentual: number }>
}) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  // Calcular valor líquido
  const totalDesc = data.descontos.reduce((s, d) => s + d.percentual, 0)
  const valorLiquido = parseFloat(
    (data.valor_cheio * (1 - totalDesc / 100)).toFixed(2)
  )

  // Buscar ano do ano letivo
  const { data: anoLetivo } = await admin
    .from('anos_letivos').select('ano').eq('id', data.ano_letivo_id).single()

  if (!anoLetivo) return { error: 'Ano letivo não encontrado' }

  // Criar matrícula
  const { data: matricula, error: matErr } = await admin
    .from('matriculas')
    .insert({
      escola_id:      escolaId,
      aluno_id:       data.aluno_id,
      ano_letivo_id:  data.ano_letivo_id,
      turma_id:       data.turma_id || null,
      valor_cheio:    data.valor_cheio,
      valor_liquido:  valorLiquido,
      dia_vencimento: data.dia_vencimento,
    })
    .select()
    .single()

  if (matErr) return { error: matErr.message }

  // Criar descontos
  if (data.descontos.length > 0) {
    await admin.from('matricula_descontos').insert(
      data.descontos.map(d => ({
        matricula_id:     matricula.id,
        tipo_desconto_id: d.tipo_desconto_id,
        percentual:       d.percentual,
      }))
    )
  }

  // Gerar 12 mensalidades
  const mensalidades = Array.from({ length: 12 }, (_, i) => {
    const mes = i + 1
    const ano = anoLetivo.ano
    const dia = data.dia_vencimento
    // Garantir dia válido para o mês (ex: fevereiro tem no máx 28)
    const diasNoMes = new Date(ano, mes, 0).getDate()
    const diaVenc = Math.min(dia, diasNoMes)
    const vencimento = `${ano}-${String(mes).padStart(2, '0')}-${String(diaVenc).padStart(2, '0')}`
    const hoje = new Date().toISOString().split('T')[0]

    return {
      escola_id:    escolaId,
      matricula_id: matricula.id,
      mes,
      ano,
      valor:        valorLiquido,
      vencimento,
      situacao:     vencimento < hoje ? 'vencido' : 'a_vencer',
    }
  })

  await admin.from('mensalidades').insert(mensalidades)

  revalidatePath(`/dashboard/alunos/${data.aluno_id}`)
  return { success: true, matricula_id: matricula.id }
}

// ── Marcar mensalidade como paga ──────────────────────────────────────────────

export async function marcarPago(mensalidadeId: string, alunoId: string) {
  const admin = createAdminClient()

  await admin.from('mensalidades').update({
    situacao: 'pago',
    pago_em:  new Date().toISOString(),
  }).eq('id', mensalidadeId)

  revalidatePath(`/dashboard/alunos/${alunoId}`)
  revalidatePath('/dashboard/financeiro')
  return { success: true }
}

// ── Reabrir mensalidade (desfazer pagamento) ──────────────────────────────────

export async function reabrirMensalidade(mensalidadeId: string, alunoId: string) {
  const admin = createAdminClient()

  const { data: mens } = await admin
    .from('mensalidades').select('vencimento').eq('id', mensalidadeId).single()

  const hoje = new Date().toISOString().split('T')[0]
  const situacao = mens && mens.vencimento < hoje ? 'vencido' : 'a_vencer'

  await admin.from('mensalidades').update({
    situacao,
    pago_em: null,
  }).eq('id', mensalidadeId)

  revalidatePath(`/dashboard/alunos/${alunoId}`)
  revalidatePath('/dashboard/financeiro')
  return { success: true }
}

// ── Salvar matrícula (criar ou editar) via tela de cadastro do aluno ──────────
// Ao salvar, gera os registros de mensalidade: o valor anual do contrato
// (mensal líquido × 12) é dividido pela quantidade de parcelas, com vencimento
// no dia de pagamento informado. Parcelas já pagas nunca são alteradas.

export async function salvarMatriculaAluno(data: {
  aluno_id: string
  matricula_id?: string
  escola_id: string
  ano_letivo_id: string
  segmento?: string
  serie?: string
  turno?: string
  horario?: string
  inicio_vigencia?: string
  fim_vigencia?: string
  qtd_parcelas: number
  dia_vencimento: number
  valor_cheio: number
  desconto_pedagogico: number
  valor_liquido: number
  valor_contaturno: number
  desconto_contaturno: number
  observacao?: string
  status: string
}) {
  const admin = createAdminClient()

  const valorLiquidoPed = parseFloat((data.valor_cheio * (1 - data.desconto_pedagogico / 100)).toFixed(2))
  const qtdParcelas = Math.min(Math.max(Math.round(data.qtd_parcelas) || 12, 1), 12)
  const diaVencimento = Math.min(Math.max(Math.round(data.dia_vencimento) || 10, 1), 28)

  const payload = {
    ano_letivo_id:        data.ano_letivo_id,
    segmento:             data.segmento       || null,
    serie:                data.serie          || null,
    turno:                data.turno          || null,
    horario:              data.horario        || null,
    inicio_vigencia:      data.inicio_vigencia || null,
    fim_vigencia:         data.fim_vigencia    || null,
    qtd_parcelas:         qtdParcelas,
    dia_vencimento:       diaVencimento,
    valor_cheio:          data.valor_cheio,
    desconto_pedagogico:  data.desconto_pedagogico,
    valor_liquido:        valorLiquidoPed,
    valor_contaturno:     data.valor_contaturno,
    desconto_contaturno:  data.desconto_contaturno,
    observacao:           data.observacao     || null,
    status:               data.status,
  }

  let matriculaId = data.matricula_id

  if (matriculaId) {
    const { error } = await admin.from('matriculas').update(payload).eq('id', matriculaId)
    if (error) return { error: error.message }
  } else {
    const { data: nova, error } = await admin.from('matriculas').insert({
      ...payload,
      escola_id: data.escola_id,
      aluno_id:  data.aluno_id,
    }).select('id').single()
    if (error) return { error: error.message }
    matriculaId = nova.id
  }

  await gerarMensalidades(matriculaId!, data.escola_id)

  revalidatePath(`/dashboard/alunos/${data.aluno_id}`)
  return { success: true }
}

// Regenera as mensalidades da matrícula: apaga as não pagas e recria a partir
// dos dados atuais (valor anual ÷ parcelas). Parcelas pagas são preservadas.
async function gerarMensalidades(matriculaId: string, escolaId: string) {
  const admin = createAdminClient()

  const { data: mat } = await admin
    .from('matriculas')
    .select('id, qtd_parcelas, dia_vencimento, valor_liquido, valor_contaturno, desconto_contaturno, inicio_vigencia, ano_letivo:anos_letivos(ano)')
    .eq('id', matriculaId)
    .single()

  if (!mat) return

  const ano = (mat.ano_letivo as any)?.ano ?? new Date().getFullYear()
  const valorContLiquido = (mat.valor_contaturno ?? 0) * (1 - (mat.desconto_contaturno ?? 0) / 100)
  const valorMensal = (mat.valor_liquido ?? 0) + valorContLiquido
  const valorAnual = valorMensal * 12
  const qtd = mat.qtd_parcelas ?? 12
  const valorParcela = parseFloat((valorAnual / qtd).toFixed(2))

  if (valorParcela <= 0) return

  // Preserva parcelas pagas; remove as demais para recriar
  const { data: pagas } = await admin
    .from('mensalidades')
    .select('mes, ano')
    .eq('matricula_id', matriculaId)
    .eq('situacao', 'pago')

  await admin
    .from('mensalidades')
    .delete()
    .eq('matricula_id', matriculaId)
    .neq('situacao', 'pago')

  const pagasSet = new Set((pagas ?? []).map(p => `${p.mes}/${p.ano}`))
  const mesInicial = mat.inicio_vigencia
    ? Math.max(1, Math.min(12, parseInt(mat.inicio_vigencia.split('-')[1], 10)))
    : 1
  const hoje = new Date().toISOString().split('T')[0]

  const novas = []
  for (let i = 0; i < qtd; i++) {
    const mesAbs = mesInicial + i
    const mes = ((mesAbs - 1) % 12) + 1
    const anoParcela = ano + Math.floor((mesAbs - 1) / 12)
    if (pagasSet.has(`${mes}/${anoParcela}`)) continue

    const diasNoMes = new Date(anoParcela, mes, 0).getDate()
    const dia = Math.min(mat.dia_vencimento ?? 10, diasNoMes)
    const vencimento = `${anoParcela}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`

    novas.push({
      escola_id:    escolaId,
      matricula_id: matriculaId,
      mes,
      ano:          anoParcela,
      valor:        valorParcela,
      vencimento,
      situacao:     vencimento < hoje ? 'vencido' : 'a_vencer',
    })
  }

  if (novas.length) await admin.from('mensalidades').insert(novas)
}

// ── Rescisão do contrato de matrícula ─────────────────────────────────────────
// Marca a matrícula como rescindida, remove as mensalidades não pagas e
// inativa o aluno.

export async function rescindirMatricula(matriculaId: string, alunoId: string) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const { error } = await admin.from('matriculas').update({
    status:        'rescindido',
    data_rescisao: new Date().toISOString().split('T')[0],
  }).eq('id', matriculaId)

  if (error) return { error: error.message }

  await admin
    .from('mensalidades')
    .delete()
    .eq('matricula_id', matriculaId)
    .neq('situacao', 'pago')

  await admin.from('alunos').update({ ativo: false }).eq('id', alunoId)

  revalidatePath(`/dashboard/alunos/${alunoId}`)
  revalidatePath('/dashboard/alunos')
  return { success: true }
}

// ── Excluir matrícula ─────────────────────────────────────────────────────────

export async function excluirMatriculaAluno(matriculaId: string, alunoId: string) {
  const admin = createAdminClient()
  await admin.from('matriculas').delete().eq('id', matriculaId)
  revalidatePath(`/dashboard/alunos/${alunoId}`)
  return { success: true }
}

// ── Tipos de desconto ─────────────────────────────────────────────────────────

export async function criarTipoDesconto(data: {
  nome: string
  percentual_padrao: number
}) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado' }

  const escolaId = await getEscolaId(user.id)
  if (!escolaId) return { error: 'Perfil não encontrado' }

  const { error } = await admin.from('tipos_desconto').insert({
    escola_id:         escolaId,
    nome:              data.nome,
    percentual_padrao: data.percentual_padrao,
  })

  if (error) return { error: error.message }

  revalidatePath('/dashboard/configuracoes')
  return { success: true }
}
