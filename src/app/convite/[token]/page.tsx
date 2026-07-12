import { buscarConvitePorToken } from '@/modules/convites/actions'
import { finalizarCadastro } from '@/modules/auth/actions'
import { notFound } from 'next/navigation'

const LABEL_PERFIL: Record<string, string> = {
  diretor: 'Diretor(a)',
  coordenador: 'Coordenador(a) Pedagógico(a)',
  professor: 'Professor(a)',
  secretaria: 'Secretaria',
  biblioteca: 'Bibliotecário(a)',
  cantina: 'Cantina',
  porteiro: 'Porteiro(a)',
  aluno: 'Aluno(a)',
  responsavel: 'Responsável',
}

export default async function ConvitePage({
  params,
  searchParams,
}: {
  params: { token: string }
  searchParams: { erro?: string }
}) {
  const convite = await buscarConvitePorToken(params.token)

  if (!convite) return notFound()

  if ((convite as any).invalido) {
    return <ConviteInvalido mensagem="Este convite já foi utilizado." />
  }

  if ((convite as any).expirado) {
    return <ConviteInvalido mensagem="Este convite expirou. Solicite um novo à secretaria da escola." />
  }

  return (
    <div className="min-h-screen bg-elos-fundo flex items-center justify-center p-4">
      <div className="w-full max-w-md">

        {/* Logo */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-2">
            <svg width="40" height="40" viewBox="0 0 52 52" fill="none">
              <circle cx="16" cy="26" r="9" stroke="#0F6E56" strokeWidth="3.5" fill="none"/>
              <circle cx="26" cy="26" r="9" stroke="#1D9E75" strokeWidth="3.5" fill="none"/>
              <circle cx="36" cy="26" r="9" stroke="#5DCAA5" strokeWidth="3.5" fill="none"/>
            </svg>
            <span className="text-3xl font-medium text-elos-600 tracking-tight">elos</span>
          </div>
        </div>

        <div className="card p-8">
          {/* Info do convite */}
          <div className="bg-elos-50 border border-elos-100 rounded-xl p-4 mb-6">
            <p className="text-xs text-elos-600 font-medium uppercase tracking-wide mb-1">
              Convite de
            </p>
            <p className="font-semibold text-gray-900 text-lg">
              {(convite as any).escola?.nome}
            </p>
            <p className="text-sm text-gray-500 mt-0.5">
              Você foi convidado como{' '}
              <span className="font-medium text-elos-600">
                {LABEL_PERFIL[convite.perfil]}
              </span>
              {(convite as any).turma && (
                <> — {(convite as any).turma.serie} ({(convite as any).turma.nome})</>
              )}
            </p>
          </div>

          <h1 className="text-xl font-medium text-gray-900 mb-1">
            Finalize seu cadastro
          </h1>
          <p className="text-sm text-gray-400 mb-6">
            Crie sua senha para acessar o elos
          </p>

          {searchParams.erro && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4 text-sm text-red-600">
              {decodeURIComponent(searchParams.erro)}
            </div>
          )}

          <form action={finalizarCadastro} className="space-y-4">
            <input type="hidden" name="token" value={params.token} />

            <div>
              <label className="label">Seu nome completo</label>
              <input
                name="nome"
                type="text"
                className="input"
                defaultValue={convite.nome || ''}
                placeholder="Nome Sobrenome"
                required
              />
            </div>

            <div>
              <label className="label">E-mail</label>
              <input
                type="email"
                className="input bg-gray-100 cursor-not-allowed"
                value={convite.email}
                disabled
              />
            </div>

            <div>
              <label className="label">Telefone (opcional)</label>
              <input
                name="telefone"
                type="tel"
                className="input"
                defaultValue={(convite as any).telefone || ''}
                placeholder="(11) 99999-9999"
              />
            </div>

            <div>
              <label className="label">CPF (opcional)</label>
              <input
                name="cpf"
                type="text"
                className="input"
                defaultValue={(convite as any).cpf || ''}
                placeholder="000.000.000-00"
              />
            </div>

            <div>
              <label className="label">Data de nascimento (opcional)</label>
              <input
                name="data_nascimento"
                type="date"
                className="input"
                defaultValue={(convite as any).data_nascimento || ''}
              />
            </div>

            <div>
              <label className="label">Crie uma senha</label>
              <input
                name="senha"
                type="password"
                className="input"
                placeholder="Mínimo 8 caracteres"
                minLength={8}
                required
              />
            </div>

            <div>
              <label className="label">Confirme a senha</label>
              <input
                name="senha_confirmacao"
                type="password"
                className="input"
                placeholder="Repita a senha"
                minLength={8}
                required
              />
            </div>

            <button type="submit" className="btn-primary btn-lg w-full mt-2">
              Criar conta e entrar
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-gray-400 mt-4">
          Ao criar sua conta, você concorda com os{' '}
          <a href="/termos" className="text-elos-600 hover:underline">Termos de Uso</a>
          {' '}e a{' '}
          <a href="/privacidade" className="text-elos-600 hover:underline">Política de Privacidade</a>
        </p>
      </div>
    </div>
  )
}

function ConviteInvalido({ mensagem }: { mensagem: string }) {
  return (
    <div className="min-h-screen bg-elos-fundo flex items-center justify-center p-4">
      <div className="w-full max-w-md text-center">
        <div className="text-5xl mb-4">⚠️</div>
        <h1 className="text-xl font-medium text-gray-900 mb-2">Convite inválido</h1>
        <p className="text-sm text-gray-500 mb-6">{mensagem}</p>
        <a href="/auth/login" className="btn-secondary inline-flex">
          Ir para o login
        </a>
      </div>
    </div>
  )
}
