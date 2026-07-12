import { createAdminClient, createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import { convidarAluno } from '@/modules/alunos/actions'
import { SEGMENTOS_EDUCACIONAIS } from '@/lib/constants'
import { iniciaisNome } from '@/lib/utils'
import Link from 'next/link'
import { AlunoDetailClient } from './AlunoDetailClient'
import type { AlunoDetail, ResponsavelDetail, MatriculaDetail, AnoLetivoBasico, SerieSegmento, AlergiaDetail, MedicamentoDetail } from './AlunoDetailClient'

// Status do registro do aluno no app: Registrado → Convidado → Habilitado
function statusRegistro(perfil_id: string | null, convite: any) {
  if (perfil_id) return { label: 'Habilitado', cls: 'badge-green', icon: 'ti-check' }
  if (!convite)  return { label: 'Registrado', cls: 'badge-blue',  icon: 'ti-user' }
  return { label: 'Convidado', cls: 'badge-amber', icon: 'ti-mail' }
}

export default async function AlunoDetailPage({ params }: { params: { id: string } }) {
  const supabase = createClient()
  const admin    = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis').select('escola_id, perfil').eq('id', user.id).single()

  if (!perfil || !['diretor', 'coordenador', 'secretaria'].includes(perfil.perfil)) {
    redirect('/dashboard')
  }

  const { data: alunoRaw } = await admin
    .from('alunos')
    .select('id, matricula, nome, cpf, data_nascimento, telefone, email, observacoes, foto_url, pais_separados, endereco, perfil_id, ativo')
    .eq('id', params.id)
    .eq('escola_id', perfil.escola_id)
    .single()

  if (!alunoRaw) notFound()

  const hoje = new Date().toISOString().split('T')[0]

  const [
    { data: responsaveisRaw },
    { data: conviteAluno },
    { data: matriculasRaw },
    { data: anosLetivosRaw },
    { data: seriesRaw },
    { data: escola },
    { data: alergiasRaw },
    { data: medicamentosRaw },
  ] = await Promise.all([
    admin.from('aluno_responsaveis')
      .select('id, nome, cpf, telefone, email, grau_parentesco, responsavel_financeiro, falecido, perfil_id')
      .eq('aluno_id', params.id)
      .order('responsavel_financeiro', { ascending: false }),

    admin.from('convites')
      .select('id, status, expira_em, criado_em')
      .eq('aluno_cadastro_id', params.id)
      .order('criado_em', { ascending: false })
      .limit(1)
      .maybeSingle(),

    admin.from('matriculas')
      .select(`
        id, ano_letivo_id, turma_id,
        segmento, serie, turno, horario,
        inicio_vigencia, fim_vigencia, qtd_parcelas, dia_vencimento,
        valor_cheio, desconto_pedagogico, valor_liquido,
        valor_contaturno, desconto_contaturno,
        status, data_rescisao, observacao,
        ano_letivo:anos_letivos(ano),
        turma:turmas(nome, serie)
      `)
      .eq('aluno_id', params.id)
      .order('criado_em', { ascending: false }),

    admin.from('anos_letivos')
      .select('id, ano')
      .eq('escola_id', perfil.escola_id)
      .order('ano', { ascending: false }),

    admin.from('segmentos_series')
      .select('segmento, serie, ordem')
      .lte('vigente_de', hoje)
      .or(`vigente_ate.is.null,vigente_ate.gt.${hoje}`)
      .order('ordem'),

    admin.from('escolas')
      .select('segmentos')
      .eq('id', perfil.escola_id)
      .single(),

    admin.from('aluno_alergias')
      .select('id, nome, gravidade, observacoes')
      .eq('aluno_id', params.id)
      .order('criado_em'),

    admin.from('aluno_medicamentos')
      .select('id, nome, posologia, horarios, uso_continuo, vigencia_inicio, vigencia_fim, observacoes, anexos')
      .eq('aluno_id', params.id)
      .order('criado_em'),
  ])

  const stAluno = statusRegistro(alunoRaw.perfil_id, conviteAluno)

  const aluno: AlunoDetail = {
    id:               alunoRaw.id,
    matricula:        alunoRaw.matricula,
    nome:             alunoRaw.nome,
    cpf:              alunoRaw.cpf,
    data_nascimento:  alunoRaw.data_nascimento,
    telefone:         alunoRaw.telefone,
    email:            alunoRaw.email,
    observacoes:      (alunoRaw as any).observacoes ?? null,
    foto_url:         (alunoRaw as any).foto_url ?? null,
    pais_separados:   (alunoRaw as any).pais_separados ?? false,
    endereco:         alunoRaw.endereco as any,
  }

  const responsaveis: ResponsavelDetail[] = (responsaveisRaw ?? []).map(r => ({
    id:                     r.id,
    nome:                   r.nome,
    cpf:                    r.cpf,
    telefone:               r.telefone,
    email:                  r.email,
    grau_parentesco:        r.grau_parentesco,
    responsavel_financeiro: r.responsavel_financeiro ?? false,
    falecido:               (r as any).falecido ?? false,
    perfil_id:              r.perfil_id,
  }))

  const matriculas: MatriculaDetail[] = (matriculasRaw ?? []).map(m => ({
    id:                  m.id,
    ano_letivo_id:       m.ano_letivo_id,
    turma_id:            m.turma_id,
    segmento:            (m as any).segmento,
    serie:               (m as any).serie,
    turno:               (m as any).turno,
    horario:             (m as any).horario,
    inicio_vigencia:     (m as any).inicio_vigencia,
    fim_vigencia:        (m as any).fim_vigencia,
    qtd_parcelas:        (m as any).qtd_parcelas ?? 12,
    dia_vencimento:      (m as any).dia_vencimento ?? 10,
    valor_cheio:         m.valor_cheio ?? 0,
    desconto_pedagogico: (m as any).desconto_pedagogico ?? 0,
    valor_liquido:       m.valor_liquido ?? 0,
    valor_contaturno:    (m as any).valor_contaturno ?? 0,
    desconto_contaturno: (m as any).desconto_contaturno ?? 0,
    status:              (m as any).status ?? 'pendente',
    data_rescisao:       (m as any).data_rescisao ?? null,
    observacao:          (m as any).observacao ?? null,
    ano_letivo:          m.ano_letivo as any,
    turma:               m.turma as any,
  }))

  const alergias: AlergiaDetail[] = (alergiasRaw ?? []).map(a => ({
    id:          a.id,
    nome:        a.nome,
    gravidade:   a.gravidade,
    observacoes: a.observacoes,
  }))

  const medicamentos: MedicamentoDetail[] = await Promise.all((medicamentosRaw ?? []).map(async m => {
    const anexosBrutos = (m.anexos as { path: string; nome: string; tipo: string }[]) ?? []
    const anexos = await Promise.all(anexosBrutos.map(async a => {
      const { data: signed } = await admin.storage
        .from('medicamentos-anexos')
        .createSignedUrl(a.path, 3600)
      return { path: a.path, nome: a.nome, tipo: a.tipo, url: signed?.signedUrl ?? null }
    }))
    return {
      id:              m.id,
      nome:            m.nome,
      posologia:       m.posologia,
      horarios:        (m.horarios as string[]) ?? [],
      uso_continuo:    m.uso_continuo,
      vigencia_inicio: m.vigencia_inicio,
      vigencia_fim:    m.vigencia_fim,
      observacoes:     m.observacoes,
      anexos,
    }
  }))

  const anosLetivos: AnoLetivoBasico[] = (anosLetivosRaw ?? []).map(a => ({
    id:  a.id,
    ano: a.ano,
  }))

  const series = (seriesRaw ?? []) as SerieSegmento[]
  const segmentosEscola = (escola?.segmentos ?? []) as string[]
  const segmentos = segmentosEscola.length > 0 ? segmentosEscola : [...SEGMENTOS_EDUCACIONAIS]

  return (
    <div>
      <div className="page-header">
        <div className="flex items-center gap-3">
          <Link href="/dashboard/alunos" className="text-gray-400 hover:text-gray-600">
            <i className="ti ti-arrow-left text-lg" aria-hidden="true" />
          </Link>
          {aluno.foto_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={aluno.foto_url} alt="" className="w-10 h-10 rounded-full object-cover" />
          ) : (
            <div className="w-10 h-10 rounded-full bg-elos-50 flex items-center justify-center text-sm font-medium text-elos-600">
              {iniciaisNome(aluno.nome)}
            </div>
          )}
          <div>
            <h1 className="text-xl font-medium text-gray-900">{aluno.nome}</h1>
            <p className="text-sm text-gray-400 mt-0.5">Matrícula {aluno.matricula}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className={`badge ${stAluno.cls}`}>
            <i className={`ti ${stAluno.icon} text-xs`} aria-hidden="true" />
            {stAluno.label}
          </span>
          <span className={`badge ${alunoRaw.ativo ? 'badge-green' : 'badge-gray'}`}>
            {alunoRaw.ativo ? 'Ativo' : 'Inativo'}
          </span>
          {!alunoRaw.perfil_id && aluno.email && (
            <form action={convidarAluno.bind(null, params.id) as any}>
              <button type="submit" className="btn-secondary btn-sm">
                <i className="ti ti-send" aria-hidden="true" />
                {conviteAluno ? 'Reenviar convite' : 'Convidar'}
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="page-body max-w-3xl">
        <AlunoDetailClient
          aluno={aluno}
          responsaveis={responsaveis}
          matriculas={matriculas}
          anosLetivos={anosLetivos}
          series={series}
          segmentos={segmentos}
          escolaId={perfil.escola_id}
          alergias={alergias}
          medicamentos={medicamentos}
        />
      </div>
    </div>
  )
}
