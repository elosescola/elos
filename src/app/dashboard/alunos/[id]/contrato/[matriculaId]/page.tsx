import { createAdminClient, createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { PrintButton } from './PrintButton'

const TURNO_LABEL: Record<string, string> = {
  manha: 'Manhã', tarde: 'Tarde', integral: 'Integral', noturno: 'Noturno',
}

function fmt(n: number | null | undefined) {
  return (n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtData(iso: string | null | undefined) {
  if (!iso) return '—'
  const [ano, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${ano}`
}

// Contrato de prestação de serviços educacionais gerado a partir da matrícula.
export default async function ContratoPage({
  params,
}: {
  params: { id: string; matriculaId: string }
}) {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: perfil } = await supabase
    .from('perfis').select('escola_id, perfil').eq('id', user.id).single()

  if (!perfil || !['diretor', 'coordenador', 'secretaria'].includes(perfil.perfil)) {
    redirect('/dashboard')
  }

  const [{ data: aluno }, { data: matricula }, { data: escola }, { data: responsaveis }] =
    await Promise.all([
      admin.from('alunos')
        .select('id, nome, matricula, cpf, data_nascimento, endereco')
        .eq('id', params.id)
        .eq('escola_id', perfil.escola_id)
        .single(),
      admin.from('matriculas')
        .select('*, ano_letivo:anos_letivos(ano), turma:turmas(nome, serie)')
        .eq('id', params.matriculaId)
        .eq('aluno_id', params.id)
        .single(),
      admin.from('escolas')
        .select('nome, cnpj, endereco, telefone')
        .eq('id', perfil.escola_id)
        .single(),
      admin.from('aluno_responsaveis')
        .select('nome, cpf, grau_parentesco, responsavel_financeiro')
        .eq('aluno_id', params.id)
        .order('responsavel_financeiro', { ascending: false }),
    ])

  if (!aluno || !matricula) notFound()

  const m = matricula as any
  const ano = m.ano_letivo?.ano ?? '—'
  const valorPedReal  = (m.valor_cheio ?? 0) * (1 - (m.desconto_pedagogico ?? 0) / 100)
  const valorContReal = (m.valor_contaturno ?? 0) * (1 - (m.desconto_contaturno ?? 0) / 100)
  const valorMensal   = valorPedReal + valorContReal
  const valorAnual    = valorMensal * 12
  const qtdParcelas   = m.qtd_parcelas ?? 12
  const valorParcela  = valorAnual / qtdParcelas

  const financeiro = (responsaveis ?? []).find(r => r.responsavel_financeiro) ?? (responsaveis ?? [])[0]
  const end = (aluno.endereco ?? {}) as any
  const endTexto = [end.rua, end.numero, end.bairro, end.cidade, end.estado, end.cep]
    .filter(Boolean).join(', ')

  const hoje = new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className="max-w-3xl mx-auto p-8 print:p-0 bg-white min-h-screen">
      {/* Barra de ações (não sai na impressão) */}
      <div className="flex items-center justify-between mb-8 print:hidden">
        <Link href={`/dashboard/alunos/${params.id}`} className="text-gray-400 hover:text-gray-600 flex items-center gap-2 text-sm">
          <i className="ti ti-arrow-left" aria-hidden="true" />
          Voltar ao aluno
        </Link>
        <PrintButton />
      </div>

      {/* Documento */}
      <div className="space-y-6 text-sm text-gray-800 leading-relaxed">
        <div className="text-center space-y-1">
          <h1 className="text-lg font-medium text-gray-900 uppercase">
            Contrato de Prestação de Serviços Educacionais
          </h1>
          <p className="text-xs text-gray-500">Ano letivo {ano} · Matrícula {aluno.matricula}</p>
        </div>

        <hr className="border-gray-200" />

        <section className="space-y-2">
          <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500">Contratada</h2>
          <p>
            <strong>{escola?.nome ?? 'Escola'}</strong>
            {(escola as any)?.cnpj && <> — CNPJ {(escola as any).cnpj}</>}
            {(escola as any)?.telefone && <> — Tel. {(escola as any).telefone}</>}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500">Contratante (responsável financeiro)</h2>
          {financeiro ? (
            <p>
              <strong>{financeiro.nome}</strong>
              {financeiro.cpf && <> — CPF {financeiro.cpf}</>}
              {financeiro.grau_parentesco && <> — {financeiro.grau_parentesco} do(a) aluno(a)</>}
            </p>
          ) : (
            <p className="text-gray-400 italic">Nenhum responsável financeiro cadastrado.</p>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500">Aluno(a)</h2>
          <p>
            <strong>{aluno.nome}</strong>
            {aluno.cpf && <> — CPF {aluno.cpf}</>}
            {aluno.data_nascimento && <> — Nascimento: {fmtData(aluno.data_nascimento)}</>}
          </p>
          {endTexto && <p className="text-gray-600">Endereço: {endTexto}</p>}
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500">Objeto</h2>
          <p>
            Prestação de serviços educacionais no ano letivo de <strong>{ano}</strong>
            {m.segmento && <>, segmento <strong>{m.segmento}</strong></>}
            {m.serie && <>, série <strong>{m.serie}</strong></>}
            {m.turno && <>, turno <strong>{TURNO_LABEL[m.turno] ?? m.turno}</strong></>}
            {m.horario && <> ({m.horario})</>}
            {m.turma && <>, turma <strong>{m.turma.serie} {m.turma.nome}</strong></>}.
          </p>
          {(m.inicio_vigencia || m.fim_vigencia) && (
            <p>
              Vigência: {fmtData(m.inicio_vigencia)} a {fmtData(m.fim_vigencia)}.
            </p>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500">Valores</h2>
          <table className="w-full text-sm border-collapse">
            <tbody>
              <tr className="border-b border-gray-100">
                <td className="py-1.5 text-gray-600">Mensalidade pedagógica</td>
                <td className="py-1.5 text-right">R$ {fmt(m.valor_cheio)}</td>
              </tr>
              {(m.desconto_pedagogico ?? 0) > 0 && (
                <tr className="border-b border-gray-100">
                  <td className="py-1.5 text-gray-600">Desconto pedagógico ({m.desconto_pedagogico}%)</td>
                  <td className="py-1.5 text-right">− R$ {fmt((m.valor_cheio ?? 0) - valorPedReal)}</td>
                </tr>
              )}
              {(m.valor_contaturno ?? 0) > 0 && (
                <tr className="border-b border-gray-100">
                  <td className="py-1.5 text-gray-600">
                    Contaturno{(m.desconto_contaturno ?? 0) > 0 && <> (desconto {m.desconto_contaturno}%)</>}
                  </td>
                  <td className="py-1.5 text-right">R$ {fmt(valorContReal)}</td>
                </tr>
              )}
              <tr className="border-b border-gray-100">
                <td className="py-1.5 text-gray-600">Valor mensal</td>
                <td className="py-1.5 text-right font-medium">R$ {fmt(valorMensal)}</td>
              </tr>
              <tr className="border-b border-gray-100">
                <td className="py-1.5 text-gray-600">Valor anual do contrato</td>
                <td className="py-1.5 text-right font-medium">R$ {fmt(valorAnual)}</td>
              </tr>
              <tr>
                <td className="py-1.5 text-gray-600">
                  Forma de pagamento
                </td>
                <td className="py-1.5 text-right">
                  {qtdParcelas}x de <strong>R$ {fmt(valorParcela)}</strong>, vencimento dia {m.dia_vencimento ?? 10}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {m.observacao && (
          <section className="space-y-2">
            <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500">Observações</h2>
            <p className="text-gray-600 whitespace-pre-wrap">{m.observacao}</p>
          </section>
        )}

        <p className="pt-4">
          E por estarem de acordo, as partes assinam o presente contrato.
        </p>

        <p className="text-gray-600">{hoje}.</p>

        <div className="grid grid-cols-2 gap-10 pt-12">
          <div className="text-center">
            <div className="border-t border-gray-400 pt-2 text-xs text-gray-600">
              {escola?.nome ?? 'Escola'} (Contratada)
            </div>
          </div>
          <div className="text-center">
            <div className="border-t border-gray-400 pt-2 text-xs text-gray-600">
              {financeiro?.nome ?? 'Responsável financeiro'} (Contratante)
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
