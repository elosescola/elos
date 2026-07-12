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
  | 'portaria' | 'tesouraria' | 'alimentacao' | 'cozinha' | 'seguranca' | 'servicos_gerais'

export type SlugSetor =
  | 'secretaria' | 'coordenacao' | 'direcao' | 'cantina' | 'biblioteca' | 'psicologia'
  | 'portaria' | 'tesouraria' | 'alimentacao' | 'cozinha' | 'seguranca' | 'servicos_gerais'

export type TipoSetor = 'padrao' | 'personalizado'

export type TipoMensagem =
  | 'texto' | 'atividade' | 'registro' | 'comunicado'
  | 'cardapio' | 'sistema' | 'arquivo' | 'documento'

export type CategoriaDocumento =
  | 'circular' | 'declaracao' | 'contrato' | 'relatorio'
  | 'cardapio' | 'calendario' | 'regulamento' | 'outros'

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
  segmentos: string[]
  // Um turno pertence a um segmento — a mesma escola pode ter horários
  // diferentes por segmento (ex.: Educação Infantil integral, Médio matutino).
  turnos: { segmento: string; slug: string; hora_inicio: string; hora_fim: string }[]
  instagram_url?: string
  site_url?: string
  ativo: boolean
  stripe_customer_id?: string
  stripe_subscription_id?: string
  plano: PlanoEscola
  status_assinatura: 'ativa' | 'cancelada' | 'inadimplente' | 'trial'
  trial_fim?: string
  configuracoes: EscolaConfig
  criado_em: string
}

export interface EscolaDocumento {
  id: string
  escola_id: string
  nome: string
  storage_path: string
  tipo_arquivo?: string
  tamanho_bytes?: number
  interno: boolean
  segmentos: string[]
  criado_por?: string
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

// status_registro: ciclo de vida do cadastro/login — independente da situação (ativo)
export type StatusRegistro = 'registrado' | 'convidado' | 'habilitado' | 'cancelado'

export interface Perfil {
  id: string
  escola_id: string
  nome: string
  email: string
  telefone?: string
  cpf?: string
  data_nascimento?: string
  turnos_disponibilidade?: string[]
  segmentos_atuacao?: string[]
  observacoes?: string
  avatar_url?: string
  perfil: PerfilUsuario
  ativo: boolean
  status_registro: StatusRegistro
  data_admissao?: string
  data_desligamento?: string
  ultimo_acesso?: string
  criado_em: string
}

export interface AnoLetivo {
  id: string
  escola_id: string
  ano: number
  ativo: boolean
  inicio?: string
  fim?: string
}

export interface Turma {
  id: string
  escola_id: string
  nome: string
  serie: string
  segmento: string
  turno: string
  ativo: boolean
  ano_letivo_id?: string
}

export interface CriarGrupoDTO {
  nome: string
  membrosIds: string[]
}

export type AlvoTransmissao =
  | { tipo: 'setor'; setorSlug: string }
  | { tipo: 'turma'; turmaId: string }
  | { tipo: 'segmento'; segmento: string }
  | { tipo: 'serie'; serie: string; anoLetivoId?: string }
  | { tipo: 'membros'; nome: string; membrosIds: string[] }

export interface PeriodoVigencia {
  inicio: string
  // null = período em vigor, sem data de término definida
  fim: string | null
}

export interface Disciplina {
  id: string
  escola_id: string
  nome: string
  categoria: 'obrigatoria' | 'complementar' | 'extra' | 'eletiva'
  ativo: boolean
  segmentos: string[]
  // Períodos em que a disciplina vigora; vazio = vigente sempre
  periodos_vigencia: PeriodoVigencia[]
  // Registra uma nova vigência automaticamente ao iniciar um novo ano letivo
  vigencia_automatica: boolean
}

export interface Convite {
  id: string
  escola_id: string
  email: string
  perfil: PerfilUsuario
  token: string
  status: StatusConvite
  nome?: string
  telefone?: string
  cpf?: string
  data_nascimento?: string
  turnos_disponibilidade?: string[]
  segmentos_atuacao?: string[]
  observacoes?: string
  setor_id?: string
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
  // Para tipo 'documento'
  documento?: {
    categoria: CategoriaDocumento
    titulo: string
    observacao?: string
    url?: string
  }
}

export interface Anexo {
  id: string
  nome: string
  tipo: 'pdf' | 'imagem' | 'video' | 'link' | 'arquivo'
  url: string
  tamanho?: string
  // metadados opcionais preenchidos ao enviar via chat
  categoria_id?: string
  categoria_nome?: string
  categoria_icone?: string
  descricao?: string
}

export interface CategoriaAnexo {
  id: string
  escola_id?: string
  slug: string
  nome: string
  icone: string
  is_sistema: boolean
  ativo: boolean
  criado_em: string
}

export interface MensagemAnexo {
  id: string
  mensagem_id: string
  canal_id: string
  escola_id: string
  remetente_id: string
  categoria_id?: string
  descricao?: string
  nome_arquivo: string
  storage_path: string
  tipo_mime?: string
  tamanho_bytes?: number
  criado_em: string
  // joins
  categoria?: Pick<CategoriaAnexo, 'id' | 'nome' | 'icone' | 'slug'>
  remetente?: Pick<Perfil, 'nome' | 'avatar_url'>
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

export interface SetorFuncao {
  id: string
  setor_id: string
  nome: string
  ativo: boolean
  criado_em: string
}

export interface Setor {
  id: string
  escola_id: string
  slug: string
  nome: string
  descricao?: string
  observacoes?: string
  icone: string
  tipo: TipoSetor
  canal_id?: string
  ativo: boolean
  telefones: string[]
  emails: string[]
  criado_em: string
  membros?: SetorMembro[]
  funcoes?: SetorFuncao[]
}

export interface SetorMembro {
  id: string
  setor_id: string
  usuario_id: string
  papel: 'membro' | 'responsavel'
  funcao_id?: string | null
  ativo: boolean
  criado_em: string
  usuario?: Pick<Perfil, 'id' | 'nome' | 'avatar_url' | 'perfil' | 'email'>
  funcao?: Pick<SetorFuncao, 'id' | 'nome'>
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
  telefone?: string
  cpf?: string
  data_nascimento?: string
  data_admissao?: string
  turnos_disponibilidade?: string[]
  segmentos_atuacao?: string[]
  observacoes?: string
  setor_id?: string
  funcao_id?: string
  turma_id?: string
  aluno_id?: string
  disciplinas_ids?: string[]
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

export interface EnviarDocumentoDTO {
  canal_id: string
  categoria: CategoriaDocumento
  titulo: string
  observacao?: string
  url?: string
  destinatario?: DestinatarioMsg
}

export interface RegistrarPresencaDTO {
  chamada_id: string
  presencas: Array<{ aluno_id: string; presente: boolean }>
}

export interface AlunoChat {
  id: string
  nome: string
  avatar_url?: string
  tipo: 'aluno'
  turma_id: string
  turma_nome: string
  turma_serie: string
}

export interface ResponsavelChat {
  id: string
  nome: string
  avatar_url?: string
  tipo: 'responsavel'
  aluno_id: string
  aluno_nome: string
  turma_id: string
  turma_nome: string
  turma_serie: string
}
