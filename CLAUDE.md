# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # development server (localhost:3000)
npm run build        # production build
npm run lint         # ESLint
npm run db:migrate   # push migrations to Supabase (requires CLI login)
npm run db:types     # generate TypeScript types from Supabase schema → src/types/database.ts
```

```bash
npm test                 # unit tests (Vitest, run once)
npm run test:watch       # unit tests in watch mode
npm run test:e2e         # E2E tests (Playwright — starts dev server automatically)
npm run test:e2e:ui      # Playwright visual UI
npm run test:e2e:install # first-time: download Chromium for Playwright
```

Unit tests live in `tests/unit/` — pure functions only, no Next.js, no Supabase.
E2E tests in `tests/e2e/` run against `localhost:3000`. The authenticated login test requires `TEST_USER_EMAIL` / `TEST_USER_PASSWORD` env vars and self-skips when absent.

### Database migrations

Migrations live in `supabase/migrations/` numbered sequentially (`001_`, `002_`, …). Apply via:
```bash
# Supabase CLI
npx supabase db push --project-ref shedzneursfjwnuebxhy
# Or paste directly into Supabase SQL Editor
```

When writing a migration: always use `IF NOT EXISTS` / `IF EXISTS`, prefer `ALTER TABLE … ADD COLUMN IF NOT EXISTS`, and use `DROP CONSTRAINT IF EXISTS` before recreating constraints.

## Architecture

### Stack
Next.js 14 App Router · TypeScript · Tailwind CSS · Supabase (Postgres + Auth + Realtime + Storage + Edge Functions) · Stripe · Anthropic API (planned) · pgvector for RAG (`ia_documentos` table with `vector(1536)` already in schema)

### Multi-tenancy
Every row in every table belongs to a `escola_id`. Supabase RLS enforces this using two SQL helpers defined in `001_schema_completo.sql`: `minha_escola_id()` and `meu_perfil()`. No application-level tenancy guard is needed beyond RLS.

### Two Supabase clients — always distinguish them
- `createClient()` in `src/lib/supabase/server.ts` — anon key + user cookie session. Respects RLS. Use for all user-scoped reads.
- `createAdminClient()` in `src/lib/supabase/server.ts` — service role key, bypasses RLS. Required for admin operations (creating users, cross-tenant writes, webhooks, canal management).
- `createClient()` in `src/lib/supabase/client.ts` — browser client, anon key only.

### Server Actions are the use-case layer
All mutations go through `'use server'` functions in `src/modules/*/actions.ts`. Pages call these directly. The only separate API routes are the Stripe webhook (`src/app/api/webhooks/stripe/route.ts`).

Modules and their exports:
- `src/modules/auth/actions.ts` — `login`, `logout`, `criarEscola`, `finalizarCadastro`
- `src/modules/convites/actions.ts` — `criarConvite`, `reenviarConvite`, `cancelarConvite`, `buscarConvitePorToken`
- `src/modules/turmas/actions.ts` — `criarTurma`, `vincularProfessor`, `desvincularProfessor`, `vincularAluno`, `desvincularAluno`
- `src/modules/chat/actions.ts` — `listarMeusCanais`, `buscarMensagens`, `enviarMensagem`, `publicarAtividade`, `criarCanalIndividual`
- `src/modules/stripe/actions.ts` — `criarCheckout`, `criarPortalFaturamento`, `processarWebhookStripe`
- `src/modules/ia/` — placeholder for Release 1.0 (see README inside)

### Canais and participantes — how communication is wired
Canais are the WhatsApp-like contacts. They are created automatically by `vincularProfessor`: one `transmissao` canal per turma+disciplina combination. The canal belongs to the turma, not the professor — if the professor changes, the existing canal (and its history) is reused and the new professor is added as admin.

`canal_participantes.ativo = false` is how access is revoked (removal from turma, professor change, school exit). Messages are never deleted — they are a school record.

When a professor is added to a turma+disciplina:
1. Check if canal already exists for that turma+disciplina → reuse it
2. If not → create canal, add professor as admin, add all alunos + responsáveis as members

When an aluno is removed from a turma:
- aluno loses canal access (ativo=false)
- each responsável loses access only if they have no other children still active in the same turma

### Domain types
`src/domain/types.ts` is the authoritative source. It defines all entities, enums, and DTOs and mirrors the SQL schema. Never duplicate type definitions elsewhere.

### CSS design system
All reusable classes are in `@layer components` in `src/app/globals.css`: `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.btn-danger`, `.btn-lg`, `.btn-sm`, `.input`, `.label`, `.card`, `.card-hover`, `.badge`, `.badge-{green,coral,amber,blue,purple,gray}`, `.sidebar`, `.main-content`, `.page-header`, `.page-body`. Use these — do not write raw Tailwind for UI primitives.

### User roles and access
`diretor | coordenador | secretaria` — admin operations (turmas, users, invites, billing).
`professor` — own turmas, attendance, grades, tasks.
`porteiro` — QR validation only.
`aluno | responsavel` — own feed and chats.
Sidebar menus are role-driven via `MENUS` map in `src/app/dashboard/layout.tsx`.

### Invite + onboarding flow
`/onboarding` → `criarEscola()` → redirect to `/dashboard` → invite from `/dashboard/usuarios` → Edge Function emails token → `/convite/[token]` → `finalizarCadastro()` creates auth user + perfil + vinculos.

### Registration status vs. situação (migration 020)
Two independent concepts on `perfis`:
- `status_registro` — lifecycle of the credential: `registrado` (cadastro created, no invite sent) → `convidado` (invite sent) → `habilitado` (accepted invite, created login). `cancelado` when `data_desligamento` is set. There is **no** "expirado" status — an expired invite stays `convidado` and can be resent.
- `ativo` — the person's **situação** in the school (ativo/inativo). Set by the ativar/desativar buttons and automatically to `false` on desligamento. People are created with `ativo = true` even before accepting the invite.

Invite acceptance does NOT gate business logic: all business rules — turma membership, canal participation, attendance, grades, QR, etc. — operate on `perfil` records regardless of `status_registro`. The invite is solely a credential-creation mechanism. `data_admissao`/`data_desligamento` track employment; filling `data_desligamento` sets `status_registro = 'cancelado'` + `ativo = false` (see `aplicarDesligamento` in `src/modules/pessoas/helpers.ts`).

### Alunos and turmas (migration 020)
The matrícula (`matriculas`, aluno × ano letivo) is the official link between aluno and turma — `UNIQUE(aluno_id, ano_letivo_id)` enforces one turma per student per year. The turma edit page manages students by setting/clearing `matriculas.turma_id`; `vinculos_aluno` (app perfis) is synced only when the aluno has `perfil_id`. Saving a matrícula regenerates its `mensalidades` (annual value = monthly total × 12, divided by `qtd_parcelas`, due on `dia_vencimento`); paid installments are never touched. `status = 'rescindido'` (contract termination) sets the aluno `ativo = false`. Photos (perfis and alunos) live in the public `avatares` storage bucket.

### Stripe
Per-escola subscriptions. `criarCheckout()` / `criarPortalFaturamento()` in `src/modules/stripe/actions.ts`. Webhook at `/api/webhooks/stripe` is idempotent (events stored in `stripe_eventos`). Import `stripe` instance only from `src/lib/stripe/client.ts`.

### Edge Functions
Supabase Deno functions in `supabase/functions/`. Currently: `enviar-convite` (calls Resend API). Invoked via `admin.functions.invoke(name, { body })`.

### AI (Release 1.0+)
Client configured at `src/lib/anthropic/client.ts` with `MODELOS` map (assistente/tutor/studio/rapido) and RAG constants. Schema already has `ia_documentos` + `buscar_documentos_similares()` SQL function. Implementation will go in `src/modules/ia/`. Student data must never be sent to external AI APIs unanoymized (LGPD + contractual).

## Brand constraints (affect code)

### Color tokens — always use `elos-*`, never `green-*`

| Token | Hex | Role |
|-------|-----|------|
| `elos-50` | `#E1F5EE` | Subtle backgrounds, hover fills |
| `elos-100` | `#9FE1CB` | Light accent, hover borders |
| `elos-200` | `#5DCAA5` | Verde Claro — hover states |
| `elos-400` | `#1D9E75` | **Verde Elos** — ALL primary interactive elements |
| `elos-600` | `#0F6E56` | **Verde Profundo** — logo, headings |
| `elos-fundo` | `#F5F9F7` | App background — never pure white |
| (no token) | `#F0997B` | **Coral — alerts only**: absences, incidents, overdue |
| (no token) | `#85B7EB` | **Blue — informational only**: neutral notices |

Coral and blue are not in the Tailwind config — use inline hex or add them if used in multiple places.

### Typography and icons
- Font: **Inter**. Max weight: **500** — never `font-bold` in UI.
- Icons: **Tabler Icons** (`ti-*` CDN), always outline, never filled, colored only in active state (`text-elos-400`).
- Name: always **`elos`** lowercase — never `Elos`, never `ELOS`.

## Source structure

```
src/
  app/              # Next.js pages, layouts, one API route (Stripe webhook)
  domain/
    types.ts        # Canonical domain types + DTOs
  modules/          # Vertical feature slices
    auth/
    convites/
    turmas/         # criarTurma, vincularProfessor/Aluno + canal auto-creation
    chat/
    stripe/
    ia/             # Placeholder — Release 1.0
  components/
    ui/badge.tsx
    layout/sidebar.tsx
    layout/page-header.tsx
  lib/
    supabase/       # client.ts (browser) + server.ts (server + admin)
    stripe/         # client.ts — stripe instance + PLANOS
    anthropic/      # client.ts — anthropic instance + MODELOS + RAG constants
    utils.ts        # gerarSlugEscola, conviteEstaValido, iniciaisNome, cn()
  middleware.ts
```

## Product context

### MVP scope (building now)
School structure setup, invite-based user onboarding, turma management with automatic canal creation, real-time chat (per-contact WhatsApp-like), attendance + grades + tasks (caderneta digital), QR-code exit authorization, creche daily log, LGPD base layer.

No AI features in MVP — AI enters Release 1.0 after 6 months of real usage generates content for RAG to work well.

### Permissions summary

| Profile | Scope |
|---------|-------|
| `diretor` | Everything |
| `coordenador` | Turmas, pedagogy, radar |
| `secretaria` | Users, documents, broadcasts |
| `professor` | Own turmas, attendance, grades, tasks |
| `porteiro` | QR validation only |
| `responsavel` | Own children's feed + chats |
| `aluno` | Own feed + tasks |

### LGPD rules that affect every feature
- Access by verified relationship only — never expose data outside the school's RLS scope.
- QR exit codes: server-generated, max 24h, single-use, CPF-linked, full audit log.
- Student data never leaves the system to train AI models.
- Families have export + erasure rights; the app must support both.

### `allowedOrigins`
`next.config.js` derives the production host from `NEXT_PUBLIC_APP_URL`. Set this env var in Vercel to enable Server Actions in production.
