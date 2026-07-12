import Link from 'next/link'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { listarSetores } from '@/modules/setores/actions'
import { listarProfessores } from '@/modules/professores/actions'
import { reenviarConvite } from '@/modules/convites/actions'
import { statusApp } from '@/modules/alunos/utils'
import { STATUS_REGISTRO_MAP, SITUACAO_MAP, PERFIL_LABEL } from '@/lib/constants'
import { iniciaisNome } from '@/lib/utils'
import {
  convidarMembroSetor, desativarMembroSetor, ativarMembroSetor,
  convidarProfessor, desativarProfessor, ativarProfessor,
  convidarAlunoForm, convidarResponsavelForm,
} from './actions'

// ── Badges ────────────────────────────────────────────────────────────────────

function EtiquetaBadge({ label }: { label: string }) {
  return <span className="badge badge-gray">{label}</span>
}

function RegistroBadge({ status }: { status: string }) {
  const s = STATUS_REGISTRO_MAP[status] ?? { label: status, cls: 'badge badge-gray' }
  return <span className={s.cls}>{s.label}</span>
}

function SituacaoBadge({ ativo }: { ativo: boolean }) {
  const s = SITUACAO_MAP[ativo ? 'ativo' : 'inativo']
  return <span className={s.cls}>{s.label}</span>
}

function Avatar({ nome, url }: { nome: string; url?: string | null }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className="w-9 h-9 rounded-full object-cover flex-shrink-0" />
  }
  return (
    <div className="w-9 h-9 rounded-full bg-elos-50 flex items-center justify-center text-xs font-medium text-elos-600 flex-shrink-0">
      {iniciaisNome(nome)}
    </div>
  )
}

// ── Linha padrão de pessoa ────────────────────────────────────────────────────

function PessoaRow({ nome, email, detalhe, etiqueta, registro, ativo, fotoUrl, children }: {
  nome: string
  email?: string | null
  detalhe?: string | null
  etiqueta: string
  registro?: string
  ativo?: boolean | null   // null = grupo sem conceito de situação
  fotoUrl?: string | null
  children?: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-3 px-5 py-3 border-b border-gray-50 last:border-0">
      <Avatar nome={nome} url={fotoUrl} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-medium text-gray-900">{nome}</p>
          <EtiquetaBadge label={etiqueta} />
          {registro && <RegistroBadge status={registro} />}
          {ativo !== null && ativo !== undefined && <SituacaoBadge ativo={ativo} />}
        </div>
        <p className="text-xs text-gray-400 truncate mt-0.5">
          {email || 'sem e-mail'}
          {detalhe && <> · {detalhe}</>}
        </p>
      </div>
      <div className="flex items-center gap-1 flex-shrink-0">
        {children}
      </div>
    </div>
  )
}

// Linha de convite pendente sem perfil (e-mail já usado em outra escola etc.)
function ConviteRow({ nome, email, enviado, conviteId }: {
  nome: string | null; email: string; enviado: boolean; conviteId: string
}) {
  return (
    <div className="flex items-center gap-3 px-5 py-3 border-b border-gray-50 last:border-0">
      <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
        <i className="ti ti-mail text-gray-400 text-base" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-medium text-gray-900">{nome || email}</p>
          <RegistroBadge status={enviado ? 'convidado' : 'registrado'} />
        </div>
        <p className="text-xs text-gray-400 truncate mt-0.5">{email}</p>
      </div>
      <form action={reenviarConvite.bind(null, conviteId) as any}>
        <button type="submit" className="btn-ghost btn-sm" title={enviado ? 'Reenviar convite' : 'Enviar convite'}>
          <i className="ti ti-send" aria-hidden="true" />
          {enviado ? 'Reenviar' : 'Convidar'}
        </button>
      </form>
    </div>
  )
}

function SectionHeader({ titulo, contagem, href }: { titulo: string; contagem: string; href: string }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide">
        {titulo} <span className="normal-case text-gray-400 font-normal">· {contagem}</span>
      </h2>
      <Link href={href} className="text-xs text-elos-600 hover:text-elos-400">
        Gerenciar cadastros
        <i className="ti ti-chevron-right text-xs ml-0.5" aria-hidden="true" />
      </Link>
    </div>
  )
}

// ── Página ────────────────────────────────────────────────────────────────────

export default async function UsuariosPage() {
  const supabase = createClient()
  const admin = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: meuPerfil } = await supabase
    .from('perfis').select('escola_id, perfil').eq('id', user.id).single()

  if (!meuPerfil || !['diretor', 'secretaria', 'coordenador'].includes(meuPerfil.perfil)) {
    redirect('/dashboard')
  }

  const escolaId = meuPerfil.escola_id

  const [setores, { professores, convitesSemPerfil }, { data: alunos }, { data: responsaveis }] =
    await Promise.all([
      listarSetores(),
      listarProfessores(),
      supabase
        .from('alunos')
        .select('id, matricula, nome, email, perfil_id, foto_url, ativo')
        .eq('escola_id', escolaId)
        .order('nome'),
      admin
        .from('aluno_responsaveis')
        .select('id, aluno_id, nome, email, grau_parentesco, perfil_id, aluno:alunos(nome)')
        .eq('escola_id', escolaId)
        .order('nome'),
    ])

  // Último convite de cada aluno e responsável (mesma derivação das telas de cadastro)
  const [{ data: convitesAlunos }, { data: convitesResponsaveis }] = await Promise.all([
    admin
      .from('convites')
      .select('aluno_cadastro_id, status, expira_em, criado_em')
      .eq('escola_id', escolaId)
      .not('aluno_cadastro_id', 'is', null)
      .order('criado_em', { ascending: false }),
    admin
      .from('convites')
      .select('responsavel_cadastro_id, status, expira_em, criado_em')
      .eq('escola_id', escolaId)
      .not('responsavel_cadastro_id', 'is', null)
      .order('criado_em', { ascending: false }),
  ])

  const conviteAluno = (convitesAlunos ?? []).reduce<Record<string, any>>((acc, c: any) => {
    if (c.aluno_cadastro_id && !acc[c.aluno_cadastro_id]) acc[c.aluno_cadastro_id] = c
    return acc
  }, {})
  const conviteResp = (convitesResponsaveis ?? []).reduce<Record<string, any>>((acc, c: any) => {
    if (c.responsavel_cadastro_id && !acc[c.responsavel_cadastro_id]) acc[c.responsavel_cadastro_id] = c
    return acc
  }, {})

  const setoresComGente = (setores as any[]).filter(s => s.membros.length > 0 || s.convites.length > 0)
  const nColaboradores = new Set(
    (setores as any[]).flatMap(s => s.membros.map((m: any) => m.usuario_id))
  ).size

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Usuários</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {nColaboradores} colaborador{nColaboradores !== 1 ? 'es' : ''} ·{' '}
            {professores.length} professor{professores.length !== 1 ? 'es' : ''} ·{' '}
            {alunos?.length || 0} aluno{alunos?.length !== 1 ? 's' : ''} ·{' '}
            {responsaveis?.length || 0} responsáve{responsaveis?.length !== 1 ? 'is' : 'l'}
          </p>
        </div>
      </div>

      <div className="page-body space-y-8">

        {/* ── Setores ─────────────────────────────────────────────────── */}
        <section>
          <SectionHeader
            titulo="Setores"
            contagem={`${nColaboradores} pessoa${nColaboradores !== 1 ? 's' : ''}`}
            href="/dashboard/setores"
          />
          <div className="space-y-4">
            {setoresComGente.map(setor => (
              <div key={setor.id} className="card">
                <div className="flex items-center gap-2 px-5 py-3 border-b border-gray-100">
                  <i className={`ti ${setor.icone} text-elos-400`} aria-hidden="true" />
                  <h3 className="text-sm font-medium text-gray-700">{setor.nome}</h3>
                  <span className="text-xs text-gray-400">
                    {setor.membros.length + setor.convites.length} membro{setor.membros.length + setor.convites.length !== 1 ? 's' : ''}
                  </span>
                </div>

                {setor.membros.map((m: any) => {
                  const registro = m.usuario?.status_registro ?? 'registrado'
                  const podeConvidar = registro === 'registrado' || registro === 'convidado'
                  const funcao = setor.funcoes.find((f: any) => f.id === m.funcao_id)
                  return (
                    <PessoaRow
                      key={m.id}
                      nome={m.usuario?.nome || '(sem nome)'}
                      email={m.usuario?.email}
                      detalhe={m.papel === 'responsavel' ? 'responsável pelo setor' : null}
                      etiqueta={funcao?.nome || PERFIL_LABEL[m.usuario?.perfil ?? ''] || m.usuario?.perfil || ''}
                      registro={registro}
                      ativo={m.ativo}
                      fotoUrl={m.usuario?.avatar_url}
                    >
                      {podeConvidar && (
                        <form action={convidarMembroSetor}>
                          <input type="hidden" name="setor_id" value={setor.id} />
                          <input type="hidden" name="usuario_id" value={m.usuario_id} />
                          <button type="submit" className="btn-ghost btn-sm" title={registro === 'registrado' ? 'Enviar convite' : 'Reenviar convite'}>
                            <i className="ti ti-send" aria-hidden="true" />
                            {registro === 'registrado' ? 'Convidar' : 'Reenviar'}
                          </button>
                        </form>
                      )}
                      {m.ativo ? (
                        <form action={desativarMembroSetor}>
                          <input type="hidden" name="setor_id" value={setor.id} />
                          <input type="hidden" name="usuario_id" value={m.usuario_id} />
                          <button type="submit" className="btn-ghost btn-sm" title="Desativar">
                            <i className="ti ti-circle-off" aria-hidden="true" />
                          </button>
                        </form>
                      ) : (
                        <form action={ativarMembroSetor}>
                          <input type="hidden" name="setor_id" value={setor.id} />
                          <input type="hidden" name="usuario_id" value={m.usuario_id} />
                          <button type="submit" className="btn-ghost btn-sm" title="Reativar">
                            <i className="ti ti-circle-check" aria-hidden="true" />
                          </button>
                        </form>
                      )}
                    </PessoaRow>
                  )
                })}

                {setor.convites.map((c: any) => (
                  <ConviteRow key={c.id} nome={c.nome} email={c.email} enviado={c.enviado} conviteId={c.id} />
                ))}
              </div>
            ))}
            {setoresComGente.length === 0 && (
              <div className="card px-5 py-8 text-center text-sm text-gray-400">
                Nenhum colaborador cadastrado nos setores.
              </div>
            )}
          </div>
        </section>

        {/* ── Professores ─────────────────────────────────────────────── */}
        <section>
          <SectionHeader
            titulo="Professores"
            contagem={`${professores.length + convitesSemPerfil.length}`}
            href="/dashboard/professores"
          />
          <div className="card">
            {professores.map((p: any) => {
              const podeConvidar = p.status_registro === 'registrado' || p.status_registro === 'convidado'
              return (
                <PessoaRow
                  key={p.id}
                  nome={p.nome || '(sem nome)'}
                  email={p.email}
                  etiqueta={PERFIL_LABEL['professor'] ?? 'Professor(a)'}
                  registro={p.status_registro}
                  ativo={p.ativo}
                  fotoUrl={p.avatar_url}
                >
                  {podeConvidar && (
                    <form action={convidarProfessor}>
                      <input type="hidden" name="professor_id" value={p.id} />
                      <button type="submit" className="btn-ghost btn-sm" title={p.status_registro === 'registrado' ? 'Enviar convite' : 'Reenviar convite'}>
                        <i className="ti ti-send" aria-hidden="true" />
                        {p.status_registro === 'registrado' ? 'Convidar' : 'Reenviar'}
                      </button>
                    </form>
                  )}
                  {p.ativo ? (
                    <form action={desativarProfessor}>
                      <input type="hidden" name="professor_id" value={p.id} />
                      <button type="submit" className="btn-ghost btn-sm" title="Desativar">
                        <i className="ti ti-circle-off" aria-hidden="true" />
                      </button>
                    </form>
                  ) : (
                    <form action={ativarProfessor}>
                      <input type="hidden" name="professor_id" value={p.id} />
                      <button type="submit" className="btn-ghost btn-sm" title="Reativar">
                        <i className="ti ti-circle-check" aria-hidden="true" />
                      </button>
                    </form>
                  )}
                </PessoaRow>
              )
            })}
            {convitesSemPerfil.map((c: any) => (
              <ConviteRow key={c.id} nome={c.nome} email={c.email} enviado={c.enviado} conviteId={c.id} />
            ))}
            {professores.length === 0 && convitesSemPerfil.length === 0 && (
              <div className="px-5 py-8 text-center text-sm text-gray-400">
                Nenhum professor cadastrado.
              </div>
            )}
          </div>
        </section>

        {/* ── Alunos ──────────────────────────────────────────────────── */}
        <section>
          <SectionHeader
            titulo="Alunos"
            contagem={`${alunos?.length || 0}`}
            href="/dashboard/alunos"
          />
          <div className="card">
            {(alunos ?? []).map(a => {
              const st = statusApp({ perfil_id: a.perfil_id, convite: conviteAluno[a.id] ?? null })
              return (
                <PessoaRow
                  key={a.id}
                  nome={a.nome}
                  email={a.email}
                  detalhe={`Matrícula ${a.matricula}`}
                  etiqueta="Aluno(a)"
                  registro={st}
                  ativo={a.ativo}
                  fotoUrl={(a as any).foto_url}
                >
                  {!a.perfil_id && a.email && (
                    <form action={convidarAlunoForm}>
                      <input type="hidden" name="aluno_id" value={a.id} />
                      <button type="submit" className="btn-ghost btn-sm" title={st === 'convidado' ? 'Reenviar convite' : 'Enviar convite'}>
                        <i className="ti ti-send" aria-hidden="true" />
                        {st === 'convidado' ? 'Reenviar' : 'Convidar'}
                      </button>
                    </form>
                  )}
                  <Link href={`/dashboard/alunos/${a.id}`} className="btn-ghost btn-sm" title="Ver cadastro">
                    <i className="ti ti-chevron-right" aria-hidden="true" />
                  </Link>
                </PessoaRow>
              )
            })}
            {(!alunos || alunos.length === 0) && (
              <div className="px-5 py-8 text-center text-sm text-gray-400">
                Nenhum aluno cadastrado.
              </div>
            )}
          </div>
          <p className="text-xs text-gray-400 mt-2">
            A situação do aluno é definida pela matrícula (rescisão de contrato) na ficha do aluno.
          </p>
        </section>

        {/* ── Responsáveis ────────────────────────────────────────────── */}
        <section>
          <SectionHeader
            titulo="Responsáveis"
            contagem={`${responsaveis?.length || 0}`}
            href="/dashboard/alunos"
          />
          <div className="card">
            {(responsaveis ?? []).map((r: any) => {
              const st = statusApp({ perfil_id: r.perfil_id, convite: conviteResp[r.id] ?? null })
              return (
                <PessoaRow
                  key={r.id}
                  nome={r.nome}
                  email={r.email}
                  detalhe={`${r.grau_parentesco || 'Responsável'} de ${r.aluno?.nome ?? '—'}`}
                  etiqueta="Responsável"
                  registro={st}
                  ativo={null}
                >
                  {!r.perfil_id && r.email && (
                    <form action={convidarResponsavelForm}>
                      <input type="hidden" name="responsavel_id" value={r.id} />
                      <input type="hidden" name="aluno_id" value={r.aluno_id} />
                      <button type="submit" className="btn-ghost btn-sm" title={st === 'convidado' ? 'Reenviar convite' : 'Enviar convite'}>
                        <i className="ti ti-send" aria-hidden="true" />
                        {st === 'convidado' ? 'Reenviar' : 'Convidar'}
                      </button>
                    </form>
                  )}
                  <Link href={`/dashboard/alunos/${r.aluno_id}`} className="btn-ghost btn-sm" title="Ver cadastro do aluno">
                    <i className="ti ti-chevron-right" aria-hidden="true" />
                  </Link>
                </PessoaRow>
              )
            })}
            {(!responsaveis || responsaveis.length === 0) && (
              <div className="px-5 py-8 text-center text-sm text-gray-400">
                Nenhum responsável cadastrado.
              </div>
            )}
          </div>
        </section>

      </div>
    </div>
  )
}
