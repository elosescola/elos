'use client'

import { useState, useEffect } from 'react'
import {
  listarAnexosCanal,
  listarCategoriasAnexo,
  gerarUrlAnexo,
  listarParticipantesCanal,
} from '@/modules/chat/actions'
import { iconeArquivo, formatarTamanho } from '@/modules/chat/utils'
import { EncaminharAnexo } from './EncaminharAnexo'

type Categoria     = { id: string; slug: string; nome: string; icone: string }
type MensagemAnexo = {
  id: string
  nome_arquivo: string
  storage_path: string
  tipo_mime?: string
  tamanho_bytes?: number
  descricao?: string
  criado_em: string
  categoria?: { id: string; nome: string; icone: string; slug: string } | null
  remetente?: { nome: string; avatar_url?: string } | null
}

type Participante = {
  id: string
  nome: string
  perfil: string
  papel: string
  // aluno
  turma_serie?: string
  turma_nome?: string
  ano?: number
  // responsavel
  filho_nome?: string
}

type Canal = {
  id: string
  nome: string
  tipo: string
  setor: string
  descricao?: string
  turma?: { nome: string; serie: string } | null
  disciplina?: { nome: string } | null
}

interface Props {
  canal: Canal
  papelNoCanal: 'membro' | 'admin' | 'readonly'
  onClose: () => void
}

type Aba = 'info' | 'anexos'

function formatarData(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

const LABEL_PERFIL: Record<string, string> = {
  diretor:     'Diretor(a)',
  coordenador: 'Coordenador(a)',
  secretaria:  'Secretaria',
  professor:   'Professor(a)',
  porteiro:    'Porteiro(a)',
  biblioteca:  'Bibliotecário(a)',
  cantina:     'Cantina',
}

function legendaParticipante(p: Participante): string {
  if (p.perfil === 'aluno') {
    const turma = [p.turma_serie, p.turma_nome].filter(Boolean).join(' ')
    return [turma, p.ano].filter(Boolean).join(' · ')
  }
  if (p.perfil === 'responsavel') {
    if (!p.filho_nome) return 'Responsável'
    const turma = [p.turma_serie, p.turma_nome].filter(Boolean).join(' ')
    return ['Resp. de ' + p.filho_nome, turma, p.ano].filter(Boolean).join(' · ')
  }
  return LABEL_PERFIL[p.perfil] ?? p.perfil
}

export function CanalInfoPanel({ canal, papelNoCanal, onClose }: Props) {
  const [aba, setAba]               = useState<Aba>('info')
  const [anexos, setAnexos]         = useState<MensagemAnexo[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [catFiltro, setCatFiltro]   = useState('')
  const [busca, setBusca]           = useState('')
  const [carregando, setCarregando] = useState(false)
  const [abrindo, setAbrindo]       = useState<string | null>(null)
  const [encaminhar, setEncaminhar] = useState<string | null>(null)
  const [participantes, setParticipantes] = useState<Participante[]>([])

  const isTransmissao = canal.tipo === 'transmissao'
  const podeVerAnexos = !isTransmissao || papelNoCanal === 'admin'

  // Carrega participantes ao abrir (grupos e individuais)
  useEffect(() => {
    if (canal.tipo === 'grupo' || canal.tipo === 'individual') {
      listarParticipantesCanal(canal.id).then(data => setParticipantes(data as Participante[]))
    }
  }, [canal.id, canal.tipo])

  // Carrega categorias uma única vez ao entrar na aba
  useEffect(() => {
    if (aba === 'anexos' && podeVerAnexos && categorias.length === 0) {
      listarCategoriasAnexo().then(cats => setCategorias(cats as Categoria[]))
    }
  }, [aba, podeVerAnexos]) // eslint-disable-line react-hooks/exhaustive-deps

  // Recarrega anexos quando muda filtro, busca ou aba
  useEffect(() => {
    if (aba !== 'anexos' || !podeVerAnexos) return
    setCarregando(true)
    listarAnexosCanal(canal.id, {
      categoriaId: catFiltro || undefined,
      busca: busca || undefined,
    }).then(data => {
      setAnexos(data as unknown as MensagemAnexo[])
      setCarregando(false)
    })
  }, [aba, canal.id, catFiltro, busca, podeVerAnexos])

  async function handleAbrir(path: string) {
    setAbrindo(path)
    const url = await gerarUrlAnexo(path)
    setAbrindo(null)
    if (url) window.open(url, '_blank')
  }

  const headerIcon =
    isTransmissao ? 'ti-speakerphone'
    : canal.tipo === 'grupo' ? 'ti-users-group'
    : 'ti-user'

  const subtitulo =
    isTransmissao && canal.disciplina
      ? `${canal.disciplina.nome}${canal.turma ? ` · ${canal.turma.serie} ${canal.turma.nome}` : ''}`
      : canal.tipo === 'grupo' ? 'Grupo'
      : 'Conversa individual'

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 z-40 bg-black/10"
        onClick={onClose}
      />

      {/* Painel deslizante */}
      <div className="fixed top-0 right-0 bottom-0 z-50 w-80 bg-white shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">

        {/* Header do painel */}
        <div className="flex items-center gap-3 px-4 py-4 border-b border-gray-100 shrink-0">
          <div className="w-10 h-10 rounded-full bg-elos-100 flex items-center justify-center text-elos-600 shrink-0">
            <span className={`${headerIcon} text-lg`} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-800 truncate">{canal.nome}</p>
            <p className="text-xs text-gray-400">{subtitulo}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 shrink-0">
            <span className="ti ti-x text-base" />
          </button>
        </div>

        {/* Abas */}
        <div className="flex border-b border-gray-100 shrink-0">
          {(['info', 'anexos'] as Aba[]).map(a => {
            if (a === 'anexos' && !podeVerAnexos) return null
            return (
              <button
                key={a}
                onClick={() => setAba(a)}
                className={`flex-1 py-2.5 text-xs font-medium transition-colors
                  ${aba === a
                    ? 'text-elos-400 border-b-2 border-elos-400'
                    : 'text-gray-400 hover:text-gray-600'}`}
              >
                {a === 'info' ? 'Informações' : 'Anexos'}
              </button>
            )
          })}
        </div>

        {/* Conteúdo */}
        <div className="flex-1 overflow-y-auto">

          {/* ── Aba Info ── */}
          {aba === 'info' && (
            <div className="p-4 flex flex-col gap-4">
              {canal.descricao && (
                <div>
                  <p className="text-[11px] text-gray-400 uppercase tracking-wide mb-1">Descrição</p>
                  <p className="text-xs text-gray-600">{canal.descricao}</p>
                </div>
              )}
              <div>
                <p className="text-[11px] text-gray-400 uppercase tracking-wide mb-1">Tipo</p>
                <p className="text-xs text-gray-600 capitalize">
                  {canal.tipo === 'transmissao' ? 'Lista de transmissão'
                    : canal.tipo === 'grupo' ? 'Grupo'
                    : 'Conversa individual'}
                </p>
              </div>
              {canal.turma && (
                <div>
                  <p className="text-[11px] text-gray-400 uppercase tracking-wide mb-1">Turma</p>
                  <p className="text-xs text-gray-600">{canal.turma.serie} {canal.turma.nome}</p>
                </div>
              )}
              {canal.disciplina && (
                <div>
                  <p className="text-[11px] text-gray-400 uppercase tracking-wide mb-1">Disciplina</p>
                  <p className="text-xs text-gray-600">{canal.disciplina.nome}</p>
                </div>
              )}
              {/* Participantes — grupos e individuais */}
              {(canal.tipo === 'grupo' || canal.tipo === 'individual') && (
                <div>
                  <p className="text-[11px] text-gray-400 uppercase tracking-wide mb-2">
                    Participantes{participantes.length > 0 ? ` · ${participantes.length}` : ''}
                  </p>
                  {participantes.length === 0 ? (
                    <p className="text-xs text-gray-300">Carregando…</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {participantes.map(p => (
                        <div key={p.id} className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-elos-50 flex items-center justify-center text-elos-600 shrink-0 text-[10px] font-medium">
                            {p.nome.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs text-gray-700 truncate">{p.nome}</p>
                            <p className="text-[10px] text-gray-400 truncate">{legendaParticipante(p)}</p>
                          </div>
                          {p.papel === 'admin' && (
                            <span className="ml-auto shrink-0 text-[9px] text-elos-600 bg-elos-50 rounded-full px-1.5 py-0.5">
                              admin
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {isTransmissao && !podeVerAnexos && (
                <div className="rounded-xl bg-gray-50 border border-gray-100 p-3 text-center">
                  <p className="text-xs text-gray-400">
                    Somente quem criou a lista de transmissão pode ver os anexos enviados.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ── Aba Anexos ── */}
          {aba === 'anexos' && podeVerAnexos && (
            <div className="flex flex-col gap-3 p-3">

              {/* Busca */}
              <div className="relative">
                <span className="ti ti-search absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-300 text-sm pointer-events-none" />
                <input
                  type="text"
                  placeholder="Buscar por nome ou descrição…"
                  value={busca}
                  onChange={e => setBusca(e.target.value)}
className="input text-xs py-1.5 pl-7 w-full bg-gray-50 border-gray-100"
                />
                {busca && (
                  <button
                    onClick={() => setBusca('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-500"
                  >
                    <span className="ti ti-x text-xs" />
                  </button>
                )}
              </div>

              {/* Filtro por categoria */}
              <div className="flex gap-1.5 flex-wrap">
                <button
                  onClick={() => setCatFiltro('')}
                  className={`px-2.5 py-1 rounded-full text-[11px] border transition-colors
                    ${!catFiltro ? 'bg-elos-50 border-elos-400 text-elos-600' : 'border-gray-200 text-gray-400 hover:border-gray-300'}`}
                >
                  Todos
                </button>
                {categorias.map(cat => (
                  <button
                    key={cat.id}
                    onClick={() => setCatFiltro(catFiltro === cat.id ? '' : cat.id)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border transition-colors
                      ${catFiltro === cat.id ? 'bg-elos-50 border-elos-400 text-elos-600' : 'border-gray-200 text-gray-400 hover:border-gray-300'}`}
                  >
                    <span className={`${cat.icone} text-xs`} />
                    {cat.nome}
                  </button>
                ))}
              </div>

              {/* Lista */}
              {carregando ? (
                <div className="flex justify-center py-8">
                  <span className="ti ti-loader-2 animate-spin text-xl text-elos-400" />
                </div>
              ) : anexos.length === 0 ? (
                <div className="py-10 flex flex-col items-center gap-2 text-gray-300">
                  <span className="ti ti-files text-3xl" />
                  <p className="text-xs">Nenhum anexo encontrado.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {anexos.map(anx => (
                    <div key={anx.id} className="rounded-xl border border-gray-100 bg-white overflow-hidden">
                      {/* Linha principal */}
                      <div className="flex items-start gap-2.5 p-2.5">
                        <div className="w-8 h-8 rounded-lg bg-elos-50 flex items-center justify-center text-elos-400 shrink-0">
                          <span className={`${iconeArquivo(anx.tipo_mime, anx.nome_arquivo)} text-base`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-gray-800 truncate">{anx.nome_arquivo}</p>
                          {anx.descricao && (
                            <p className="text-[11px] text-gray-500 mt-0.5 line-clamp-2">{anx.descricao}</p>
                          )}
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            {anx.categoria && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-elos-600 bg-elos-50 rounded-full px-2 py-0.5">
                                <span className={`${anx.categoria.icone} text-[10px]`} />
                                {anx.categoria.nome}
                              </span>
                            )}
                            {anx.tamanho_bytes && (
                              <span className="text-[10px] text-gray-300">{formatarTamanho(anx.tamanho_bytes)}</span>
                            )}
                            <span className="text-[10px] text-gray-300">{formatarData(anx.criado_em)}</span>
                          </div>
                          {anx.remetente && (
                            <p className="text-[10px] text-gray-300 mt-0.5">por {anx.remetente.nome}</p>
                          )}
                        </div>
                      </div>
                      {/* Ações */}
                      <div className="flex border-t border-gray-50">
                        <button
                          onClick={() => handleAbrir(anx.storage_path)}
                          disabled={abrindo === anx.storage_path}
                          className="flex-1 flex items-center justify-center gap-1.5 py-2 text-[11px] text-gray-500 hover:text-elos-400 hover:bg-elos-50 transition-colors disabled:opacity-50"
                        >
                          {abrindo === anx.storage_path
                            ? <span className="ti ti-loader-2 animate-spin text-xs" />
                            : <span className="ti ti-eye text-xs" />}
                          Abrir
                        </button>
                        <div className="w-px bg-gray-50" />
                        <button
                          onClick={() => setEncaminhar(anx.id)}
                          className="flex-1 flex items-center justify-center gap-1.5 py-2 text-[11px] text-gray-500 hover:text-elos-400 hover:bg-elos-50 transition-colors"
                        >
                          <span className="ti ti-share text-xs" />
                          Encaminhar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal de encaminhar */}
      {encaminhar && (
        <EncaminharAnexo
          anexoId={encaminhar}
          canalAtualId={canal.id}
          onClose={() => setEncaminhar(null)}
          onEncaminhado={() => setEncaminhar(null)}
        />
      )}
    </>
  )
}
