// ─────────────────────────────────────────────────────────────────────────────
// ELOS — Tipos do domínio
// Espelha o schema do banco. Atualizar com:
//   npm run db:types
// ─────────────────────────────────────────────────────────────────────────────

export type PerfilUsuario =
  | 'diretor' | 'coordenador' | 'professor' | 'secretaria'
  | 'biblioteca' | 'cantina' | 'porteiro' | 'aluno' | 'responsavel'

export type StatusConvite = 'pendente' | 'aceito' | 'expirado' | 'cancelado'

export type TipoCanal = 'individual' | 'transmissao' | 'grupo'

export type SetorCanal =
  | 'professor' | 'secretaria' | 'coordenacao' | 'cantina'
  | 'biblioteca' | 'psicologia' | 'direcao' | 'geral'
  | 'aluno' | 'responsavel' | 'funcionario' | 'turma' | 'grupo'

export type TipoMensagem =
  | 'texto' | 'atividade' | 'registro' | 'comunicado'
  | 'cardapio' | 'sistema' | 'arquivo'

export type CategoriaAtividade = 'tarefa' | 'prova' | 'trabalho' | 'material'

export type StatusAtividade = 'pendente' | 'entregue' | 'atrasada' | 'cancelada'

export type TipoRegistro = 'nota' | 'falta' | 'ocorrencia'

export type DestinatarioMsg = 'aluno' | 'responsavel' | 'ambos'

export type PlanoEscola = 'trial' | 'base' | 'pro'

// ── Entidades principais ──────────────────────────────────────────────────────

export interface Escola {
  id: string
  nome: string
  slug: string
  cnpj?: string
  email: string
  telefone?: string
  endereco?: {
    rua?: string
    numero?: string
    bairro?: string
    cidade?: string
    estado?: string
    cep?: string
  }
  logo_url?: string
  ativo: boolean
  stripe_customer_id?: string
  stripe_subscription_id?: string
  plano: PlanoEscola
  status_assinatura: 'ativa' | 'cancelada' | 'inadimplente' | 'trial'
  trial_fim?: string
  configuracoes: EscolaConfig
  criado_em: string
}

export interface EscolaConfig {
  modulos: {
    biblioteca: boolean
    cantina: boolean
    psicologia: boolean
    ia_assistente: boolean
    radar_atencao: boolean
    qr_saida: boolean
  }
  notificacoes: {
    falta_automatica: boolean
    prazo_tarefa: boolean
    nota_lancada: boolean
  }
}

export interface Perfil {
  id: string
  escola_id: string
  nome: string
  email: string
  telefone?: string
  avatar_url?: string
  perfil: PerfilUsuario
  ativo: boolean
  ultimo_acesso?: string
  criado_em: string
}

export interface Turma {
  id: string
  escola_id: string
  nome: string
  serie: string
  segmento: string
  turno: string
  ativo: boolean
}

export interface Disciplina {
  id: string
  escola_id: string
  nome: string
  ativo: boolean
}

export interface Convite {
  id: string
  escola_id: string
  email: string
  perfil: PerfilUsuario
  token: string
  status: StatusConvite
  nome?: string
  turma_id?: string
  aluno_id?: string
  criado_por?: string
  expira_em: string
  aceito_em?: string
  criado_em: string
  // joins
  escola?: Pick<Escola, 'nome' | 'logo_url'>
  turma?: Pick<Turma, 'nome' | 'serie'>
}

export interface Canal {
  id: string
  escola_id: string
  tipo: TipoCanal
  setor: SetorCanal
  nome: string
  descricao?: string
  turma_id?: string
  disciplina_id?: string
  ia_ativa: boolean
  ativo: boolean
  criado_em: string
  // computed
  nao_lidas?: number
  ultima_mensagem?: Pick<Mensagem, 'conteudo' | 'tipo' | 'criado_em'>
  // joins
  turma?: Pick<Turma, 'nome' | 'serie'>
  disciplina?: Pick<Disciplina, 'nome'>
}

export interface Mensagem {
  id: string
  canal_id: string
  escola_id: string
  autor_id?: string
  autor_tipo: 'humano' | 'ia' | 'sistema'
  tipo: TipoMensagem
  conteudo?: string
  payload: MensagemPayload
  destinatario: DestinatarioMsg
  anexos: Anexo[]
  editada: boolean
  deletada: boolean
  resposta_para?: string
  criado_em: string
  // joins
  autor?: Pick<Perfil, 'nome' | 'avatar_url' | 'perfil'>
  lida?: boolean
}

export interface MensagemPayload {
  // Para tipo 'atividade'
  atividade?: {
    id: string
    categoria: CategoriaAtividade
    titulo: string
    disciplina: string
    data_envio: string
    data_evento?: string
    label_data?: string
    descricao?: string
    material_id?: string
  }
  // Para tipo 'registro'
  registro?: {
    tipo: TipoRegistro
    descricao: string
    valor?: number
  }
  // Para tipo 'comunicado'
  comunicado?: {
    titulo: string
    texto: string
    categoria: string
  }
  // Para tipo 'cardapio'
  cardapio?: {
    semana: string
    dias: Array<{ dia: string; prato: string }>
  }
}

export interface Anexo {
  id: string
  nome: string
  tipo: 'pdf' | 'imagem' | 'video' | 'link' | 'arquivo'
  url: string
  tamanho?: string
}

export interface Atividade {
  id: string
  escola_id: string
  canal_id: string
  professor_id: string
  turma_id: string
  disciplina_id: string
  categoria: CategoriaAtividade
  titulo: string
  descricao?: string
  data_evento?: string
  anexos: Anexo[]
  material_id?: string
  ativo: boolean
  criado_em: string
  // joins
  disciplina?: Pick<Disciplina, 'nome'>
  turma?: Pick<Turma, 'nome'>
  professor?: Pick<Perfil, 'nome'>
  entrega?: Entrega
}

export interface Entrega {
  id: string
  atividade_id: string
  aluno_id: string
  status: StatusAtividade
  entregue_em?: string
  nota?: number
  feedback?: string
}

export interface RegistroAluno {
  id: string
  escola_id: string
  aluno_id: string
  professor_id: string
  disciplina_id?: string
  tipo: TipoRegistro
  descricao: string
  valor?: number
  bimestre?: number
  data: string
  visivel_aluno: boolean
  visivel_responsavel: boolean
  criado_em: string
  // joins
  professor?: Pick<Perfil, 'nome'>
  disciplina?: Pick<Disciplina, 'nome'>
}

export interface AutorizacaoSaida {
  id: string
  escola_id: string
  aluno_id: string
  autorizador_id: string
  token: string
  autorizado_nome?: string
  autorizado_cpf_hash?: string
  autorizado_grau?: string
  valido_ate: string
  usado: boolean
  usado_em?: string
  revogado: boolean
  criado_em: string
  // joins
  aluno?: Pick<Perfil, 'nome' | 'avatar_url'>
}

// ── DTOs de entrada ────────────────────────────────────────────────────────────

export interface CriarConviteDTO {
  email: string
  perfil: PerfilUsuario
  nome?: string
  turma_id?: string
  aluno_id?: string
}

export interface FinalizarCadastroDTO {
  token: string
  senha: string
  nome: string
  telefone?: string
}

export interface EnviarMensagemDTO {
  canal_id: string
  tipo: TipoMensagem
  conteudo?: string
  payload?: MensagemPayload
  anexos?: Anexo[]
  destinatario?: DestinatarioMsg
  resposta_para?: string
}

export interface CriarAtividadeDTO {
  canal_id: string
  turma_id: string
  disciplina_id: string
  categoria: CategoriaAtividade
  titulo: string
  descricao?: string
  data_evento?: string
  anexos?: Anexo[]
  destinatario?: DestinatarioMsg
}

export interface RegistrarPresencaDTO {
  chamada_id: string
  presencas: Array<{ aluno_id: string; presente: boolean }>
}
