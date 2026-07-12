import { createClient, createAdminClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { SEGMENTOS_EDUCACIONAIS } from '@/lib/constants'
import { TurmasClient, type TurmaItem, type SerieSegmento } from './TurmasClient'

export default async function TurmasPage() {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis').select('escola_id, perfil').eq('id', user.id).single()

  if (!perfil || !['diretor', 'coordenador', 'secretaria'].includes(perfil.perfil)) {
    redirect('/dashboard')
  }

  const escolaId = perfil.escola_id
  const hoje = new Date().toISOString().split('T')[0]

  const [{ data: turmasRaw }, { data: seriesRaw }, { data: escola }] = await Promise.all([
    admin
      .from('turmas')
      .select(`
        id, nome, serie, segmento, turno, ativo,
        ano_letivo:anos_letivos(ano),
        matriculas(count)
      `)
      .eq('escola_id', escolaId)
      .order('serie'),
    admin
      .from('segmentos_series')
      .select('segmento, serie, ordem')
      .lte('vigente_de', hoje)
      .or(`vigente_ate.is.null,vigente_ate.gt.${hoje}`)
      .order('ordem'),
    admin
      .from('escolas')
      .select('segmentos')
      .eq('id', escolaId)
      .single(),
  ])

  const turmas: TurmaItem[] = (turmasRaw ?? []).map((t: any) => ({
    id:       t.id,
    nome:     t.nome,
    serie:    t.serie,
    segmento: t.segmento,
    turno:    t.turno,
    ativo:    t.ativo,
    ano:      t.ano_letivo?.ano ?? null,
    nAlunos:  t.matriculas?.[0]?.count ?? 0,
  }))

  const series = (seriesRaw ?? []) as SerieSegmento[]

  // Segmentos da escola; sem configuração, oferece o catálogo padrão
  const segmentosEscola = (escola?.segmentos ?? []) as string[]
  const segmentos = segmentosEscola.length > 0 ? segmentosEscola : [...SEGMENTOS_EDUCACIONAIS]

  const anoAtual = new Date().getFullYear()
  const nAtivas = turmas.filter(t => t.ativo && t.ano === anoAtual).length

  return (
    <TurmasClient
      turmas={turmas}
      series={series}
      segmentos={segmentos}
      anoAtual={anoAtual}
      subtitle={`${nAtivas} turma${nAtivas !== 1 ? 's' : ''} ativa${nAtivas !== 1 ? 's' : ''} em ${anoAtual}`}
    />
  )
}
