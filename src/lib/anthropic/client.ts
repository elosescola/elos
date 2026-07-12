import Anthropic from '@anthropic-ai/sdk'

export const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
})

/**
 * Modelos por módulo de IA do Elos.
 *
 * - assistente: Elos IA por contato (RAG + respostas 24/7) — Release 1.0
 * - tutor:      Elos Tutor socrático (nunca entrega resposta direta) — Release 3.0
 * - studio:     Elos Studio (planos de aula, provas, adaptações) — Release 2.0
 * - rapido:     Classificações, extração de dados, tarefas simples
 */
export const MODELOS = {
  assistente:  'claude-opus-4-8',
  tutor:       'claude-opus-4-8',
  studio:      'claude-sonnet-4-6',
  rapido:      'claude-haiku-4-5-20251001',
} as const

export type ModeloIA = keyof typeof MODELOS

/**
 * Limite de tokens de contexto para o RAG.
 * Balanceia qualidade de resposta com custo de API.
 */
export const RAG_MAX_TOKENS = 4096
export const RAG_TOP_K = 5
