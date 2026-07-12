# Módulo ia — Elos IA por contato (Release 1.0)

Este módulo implementa a IA assistente por contato via RAG (Retrieval-Augmented Generation).

## Arquitetura planejada

```
src/modules/ia/
  actions.ts     — Server Actions: invocar IA, indexar documento, ativar IA em canal
  rag.ts         — Pipeline RAG: embed query → buscar_documentos_similares() → montar contexto → Claude
  prompts.ts     — System prompts por setor (professor, secretaria, cantina, biblioteca, coordenação)
```

## Fluxo de uma mensagem com IA ativa

1. Família envia mensagem em canal com `ia_ativa = true`
2. `enviarMensagem()` no módulo chat invoca `supabase.functions.invoke('resposta-ia')`
3. Edge Function gera embedding da pergunta (Anthropic Embeddings API)
4. `buscar_documentos_similares()` retorna os top-K chunks do canal (pgvector)
5. Claude recebe: system prompt do setor + chunks como contexto + pergunta
6. Se score de confiança baixo → responde "Vou verificar com [nome]" + notifica humano
7. Humano retoma conversa com histórico completo visível

## Cliente e constantes

```ts
import { anthropic, MODELOS, RAG_MAX_TOKENS, RAG_TOP_K } from '@/lib/anthropic/client'

// Usar MODELOS.assistente para respostas do canal
// Usar RAG_TOP_K para número de chunks
// Usar RAG_MAX_TOKENS para limite de resposta
```

## Restrição LGPD

Dados de alunos NÃO podem ser enviados para a API da Anthropic sem anonimização.
Documentos indexados devem ser conteúdo pedagógico (planos de aula, regimento, cardápio),
nunca registros pessoais de alunos (laudos, ocorrências, notas individuais).
