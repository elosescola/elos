# Roadmap — elos

> Última atualização: 2026-07-08. Este arquivo é a fonte única do roadmap.
> Escopo de produto e regras de negócio: ver `CLAUDE.md`. Plano técnico da IA: ver `src/modules/ia/README.md`.

## Visão de releases

| Release | Tema | Critério de entrada |
|---------|------|---------------------|
| **MVP** | Estrutura da escola, comunicação e caderneta digital | Em desenvolvimento agora |
| **Release 1.0** | IA por contato (RAG) + Radar de Atenção | Após ~6 meses de uso real, quando houver dados suficientes para o RAG |
| **Futuro** | Cantina, biblioteca, app PWA | Após Release 1.0 |

---

## ✅ Pronto

- **Fundação** — schema multi-tenant com RLS (19 migrations), suporte multi-escola, middleware de proteção de rotas.
- **Auth + onboarding** — login, criação de escola (`/onboarding`), troca de escola.
- **Convites** — criar/reenviar/cancelar, aceite via `/convite/[token]`, email automático (Edge Function `enviar-convite` + Resend).
- **Gestão escolar** — escola, setores, disciplinas, turmas (com criação automática de canais), professores, alunos + matrículas, usuários.
- **Chat** — tempo real (Supabase Realtime), anexos, encaminhamento, documentos por canal, publicação de atividade pelo chat, conversas individuais.
- **Chamada digital** — registro de presença por turma+disciplina (professor).
- **Área do responsável** — `/dashboard/filho` com filhos vinculados.
- **Billing** — Stripe: checkout, portal de faturamento, webhook idempotente.
- **Testes** — 15 specs E2E (Playwright) + suites unitárias (Vitest).

## 🔨 MVP — pendente

Itens do escopo do MVP que ainda não foram implementados (a maioria já tem página placeholder e/ou schema pronto no banco):

- [ ] **Atividades (caderneta digital)** — módulo próprio de tarefas e provas; hoje o professor publica via chat como workaround. Página placeholder em `/dashboard/atividades`.
- [ ] **Notas** — lançamento e consulta de notas (parte da caderneta digital).
- [ ] **QR code de saída** — geração (responsável) e validação (porteiro). Schema pronto (`autorizacoes_saida`); página placeholder em `/dashboard/qrcode`. Regras LGPD: server-generated, máx. 24h, uso único, vinculado a CPF, log de auditoria.
- [ ] **Comunicados** — broadcasts da secretaria/direção. Placeholder em `/dashboard/comunicados`.
- [ ] **Documentos** — gestão de documentos da escola. Placeholder em `/dashboard/documentos`.
- [ ] **Materiais** — apostilas e materiais por disciplina (visão do aluno). Placeholder em `/dashboard/materiais`.
- [ ] **Diário da creche** — registro diário (alimentação, sono, higiene). Sem placeholder ainda.
- [ ] **Camada base LGPD** — exportação e apagamento de dados por família.

## 🤖 Release 1.0 — IA

Detalhamento técnico em `src/modules/ia/README.md`. Infra já preparada: pgvector + tabela `ia_documentos` + função `buscar_documentos_similares()` no schema; cliente Anthropic configurado em `src/lib/anthropic/client.ts`.

- [ ] **IA assistente por contato** — RAG por canal (embed → busca vetorial → Claude), com fallback para humano quando a confiança for baixa.
- [ ] **Indexação de documentos** — apenas conteúdo pedagógico (planos, regimento, cardápio); nunca dados pessoais de alunos (LGPD).
- [ ] **Radar de Atenção** — cruzamento de presença, notas e participação para sinalizar alunos que precisam de atenção. Placeholder em `/dashboard/radar` (diretor/coordenador).

## 🔭 Futuro

- [ ] Módulo de cantina e biblioteca (setores já existem na estrutura).
- [ ] App PWA (mobile).

---

## Como manter este arquivo

Ao concluir um item, mova-o para a seção **Pronto** (resumido em uma linha). Ao mudar o escopo de uma release, atualize a tabela de visão e a data no topo.
