// UI labels and icon maps shared across multiple pages/components.
// Keep in sync with PerfilUsuario and SlugSetor in src/domain/types.ts.

export type SetorPadraoConfig = {
  slug: string
  nome: string
  icone: string
  perfil?: string
  autoCreate: boolean
}

// Catálogo completo de setores padrão do sistema.
// autoCreate=true → criado automaticamente no onboarding da escola
// (e garantido para escolas existentes ao abrir a tela de Setores).
export const SETORES_PADRAO_CONFIG: SetorPadraoConfig[] = [
  { slug: 'direcao',         nome: 'Diretoria',        icone: 'ti-school',          perfil: 'diretor',     autoCreate: true  },
  { slug: 'secretaria',      nome: 'Secretaria',       icone: 'ti-file-text',       perfil: 'secretaria',  autoCreate: true  },
  { slug: 'coordenacao',     nome: 'Coordenação',      icone: 'ti-users-group',     perfil: 'coordenador', autoCreate: true  },
  { slug: 'portaria',        nome: 'Portaria',         icone: 'ti-door',            perfil: 'porteiro',    autoCreate: true  },
  { slug: 'biblioteca',      nome: 'Biblioteca',       icone: 'ti-books',           perfil: 'biblioteca',  autoCreate: true  },
  { slug: 'tesouraria',      nome: 'Tesouraria',       icone: 'ti-coin',            autoCreate: true       },
  { slug: 'alimentacao',     nome: 'Cantina',          icone: 'ti-chef-hat',        perfil: 'cantina',     autoCreate: true  },
  { slug: 'cozinha',         nome: 'Cozinha',          icone: 'ti-tools-kitchen-2', autoCreate: true       },
  { slug: 'seguranca',       nome: 'Segurança',        icone: 'ti-shield',          autoCreate: true       },
  { slug: 'servicos_gerais', nome: 'Serviços Gerais',  icone: 'ti-tool',            autoCreate: false      },
]

// ── Status do registro (perfis.status_registro) ───────────────────────────────
// registrado  = cadastro criado, convite ainda não enviado
// convidado   = convite enviado, aguardando aceite
// habilitado  = pessoa aceitou o convite e criou o login
// cancelado   = desligado (data_desligamento preenchida)
export const STATUS_REGISTRO_MAP: Record<string, { label: string; cls: string }> = {
  registrado: { label: 'Registrado', cls: 'badge badge-blue'  },
  convidado:  { label: 'Convidado',  cls: 'badge badge-amber' },
  habilitado: { label: 'Habilitado', cls: 'badge badge-green' },
  cancelado:  { label: 'Cancelado',  cls: 'badge badge-gray'  },
}

// Situação (ativo/inativo) — independente do status do registro
export const SITUACAO_MAP: Record<string, { label: string; cls: string }> = {
  ativo:   { label: 'Ativo',   cls: 'badge badge-green' },
  inativo: { label: 'Inativo', cls: 'badge badge-gray'  },
}

export const SEGMENTOS_EDUCACIONAIS = [
  'Educação Infantil',
  'Fundamental I',
  'Fundamental II',
  'Ensino Médio',
] as const

// Turnos de atendimento da escola (configuração institucional — independente
// do campo livre turmas.turno).
export const TURNOS_ESCOLA_CONFIG = [
  { slug: 'matutino',       label: 'Matutino' },
  { slug: 'vespertino',     label: 'Vespertino' },
  { slug: 'noturno',        label: 'Noturno' },
  { slug: 'integral_manha', label: 'Integral Manhã' },
  { slug: 'integral_tarde', label: 'Integral Tarde' },
] as const

// Turnos oferecidos ao cadastrar/editar turma (campo livre turmas.turno) —
// mesmos rótulos de TURNOS_ESCOLA_CONFIG, para manter consistência.
export const TURNOS_TURMA = TURNOS_ESCOLA_CONFIG.map(t => t.label)

export const PERFIL_LABEL: Record<string, string> = {
  diretor:     'Diretor(a)',
  coordenador: 'Coordenador(a)',
  secretaria:  'Secretaria',
  professor:   'Professor(a)',
  biblioteca:  'Biblioteca',
  cantina:     'Cantina',
  psicologia:  'Psicologia',
  porteiro:    'Porteiro(a)',
  aluno:       'Aluno(a)',
  responsavel: 'Responsável',
}

export const SETOR_ICON: Record<string, string> = {
  secretaria:      'ti-file-text',
  coordenacao:     'ti-users-group',
  direcao:         'ti-building-school',
  cantina:         'ti-chef-hat',
  biblioteca:      'ti-books',
  psicologia:      'ti-brain',
  portaria:        'ti-door',
  tesouraria:      'ti-coin',
  alimentacao:     'ti-chef-hat',
  servicos_gerais: 'ti-tool',
  professor:       'ti-school',
  turma:           'ti-school',
  geral:           'ti-users-group',
  personalizado:   'ti-layout-sidebar',
}

export const TIPO_CANAL_ICON: Record<string, string> = {
  individual:  'ti-user',
  grupo:       'ti-users-group',
  transmissao: 'ti-speakerphone',
}

export const PERFIL_PARA_SETOR: Partial<Record<string, string>> = {
  diretor:     'direcao',
  secretaria:  'secretaria',
  coordenador: 'coordenacao',
  biblioteca:  'biblioteca',
  cantina:     'cantina',
}

// Labels para agrupar perfis no seletor de contatos/membros
export const PERFIL_GRUPO_LABEL: Record<string, string> = {
  diretor:     'Diretoria',
  coordenador: 'Coordenação',
  secretaria:  'Secretaria',
  professor:   'Professores',
  biblioteca:  'Biblioteca',
  cantina:     'Cantina',
  porteiro:    'Portaria',
  aluno:       'Alunos',
  responsavel: 'Responsáveis',
}

// Ordem de exibição dos perfis no seletor de contatos
export const PERFIL_ORDEM = [
  'diretor', 'coordenador', 'secretaria', 'professor',
  'biblioteca', 'cantina', 'porteiro', 'aluno', 'responsavel',
] as const

// Mapeamento inverso: slug do setor → perfil no sistema
export const SETOR_PARA_PERFIL: Partial<Record<string, string>> = {
  direcao:         'diretor',
  secretaria:      'secretaria',
  coordenacao:     'coordenador',
  portaria:        'porteiro',
  biblioteca:      'biblioteca',
  cantina:         'cantina',
  alimentacao:     'cantina',
  tesouraria:      'secretaria',
  cozinha:         'cantina',
  seguranca:       'porteiro',
  servicos_gerais: 'secretaria',
}
