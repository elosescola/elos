---

# Arquitetura do Projeto Elos

O Elos segue uma arquitetura em camadas, baseada em Clean Architecture, DDD e Modular Monolith, garantindo separação de responsabilidades, testabilidade, escalabilidade e segurança desde o MVP.

## Estrutura de Pastas (MVP)

```
src/
  domain/            # Núcleo de regras de negócio (entidades, value objects, serviços, eventos)
  application/       # Orquestração de casos de uso (use cases, DTOs, validação, auth context)
  infrastructure/    # Implementação de interfaces (banco, cache, fila, storage, IA, logger, config, http)
  api/               # Rotas, controllers, middlewares, schemas
  presentation/      # PWA, painel admin, futuros apps
  shared/            # Utilitários, tipos, constantes, erros

tests/               # Testes de unidade, integração, e2e, segurança
public/              # Assets públicos
config/              # Configurações de ambiente
scripts/             # Scripts auxiliares
```

## Princípios Arquiteturais

1. **Segurança por design**
2. **Separação de responsabilidades**
3. **Regra de negócio em um único lugar**
4. **Escala horizontal por padrão**
5. **Testabilidade como requisito**
6. **Observabilidade nativa**
7. **Falha controlada**
8. **Evolução sem reescrita**

## Convenções
- Domínio não depende de infraestrutura.
- Use Cases são classes com método `execute()`.
- Testes obrigatórios para domínio e casos de uso.
- Configuração sensível fora do código (env, secrets).
- ADRs para decisões arquiteturais relevantes.

## Próximos Passos
- Migrar/mover arquivos para as novas camadas.
- Implementar testes automatizados.
- Documentar ADRs e decisões técnicas.

---

> "A escola que adota o Elos não está comprando um software. Está adotando uma filosofia: tecnologia para aproximar, ensinar e proteger."

---

# elos — Aplicação Web Completa

Plataforma de comunicação escolar construída com Next.js 14, Supabase e Stripe.

## Stack

- **Frontend**: Next.js 14 (App Router) + TypeScript + Tailwind CSS
- **Backend**: Supabase (PostgreSQL + Auth + Realtime + Storage + Edge Functions)
- **Pagamentos**: Stripe (assinaturas por escola)
- **IA**: Anthropic API com RAG via pgvector
- **Deploy**: Vercel + GitHub

## Setup local

### 1. Pré-requisitos

```bash
node -v   # >= 18
npm -v    # >= 9
```

### 2. Instalar dependências

```bash
cd elos-web
npm install
```

### 3. Configurar variáveis de ambiente

```bash
cp .env.local.example .env.local
```

Editar `.env.local` com:
- `SUPABASE_SERVICE_ROLE_KEY` — no painel Supabase > Project Settings > API
- `STRIPE_SECRET_KEY` — no painel Stripe > Developers > API Keys
- `STRIPE_WEBHOOK_SECRET` — criado ao configurar o webhook no Stripe
- `ANTHROPIC_API_KEY` — em console.anthropic.com

### 4. Aplicar migrations no banco

Copiar o conteúdo de `supabase/migrations/001_schema_completo.sql`
e executar no SQL Editor do painel Supabase.

OU com Supabase CLI:
```bash
npx supabase login
npx supabase db push --project-ref shedzneursfjwnuebxhy
```

### 5. Configurar Stripe

No painel Stripe:
1. Criar produto "elos Base" com preço recorrente mensal
2. Criar produto "elos Pro" com preço recorrente mensal
3. Copiar os `price_xxx` para `.env.local`
4. Configurar webhook apontando para `https://seudominio.com/api/webhooks/stripe`
   com os eventos: `customer.subscription.*` e `invoice.payment_failed`

### 6. Rodar em desenvolvimento

```bash
npm run dev
```

Acesse: `http://localhost:3000`

## Fluxo de onboarding

1. **Escola** acessa `/onboarding` → cria conta de diretor
2. **Diretor** acessa `/dashboard/usuarios` → convida professores, alunos, responsáveis
3. **Convidado** recebe email → acessa `/convite/[token]` → finaliza cadastro
4. **Todos** acessam `/auth/login` → entram no dashboard pelo seu perfil

## Estrutura do projeto

```
src/
├── app/
│   ├── auth/login/          # Tela de login
│   ├── convite/[token]/     # Aceitar convite
│   ├── onboarding/          # Cadastrar escola
│   ├── dashboard/
│   │   ├── layout.tsx       # Sidebar + proteção de rota
│   │   ├── page.tsx         # Home / resumo
│   │   ├── usuarios/        # Gestão de usuários e convites
│   │   ├── turmas/          # Gestão de turmas
│   │   ├── chat/            # Módulo de mensagens
│   │   ├── chamada/         # Registro de chamada
│   │   ├── radar/           # Radar de atenção
│   │   ├── qrcode/          # Validação QR de saída
│   │   └── assinatura/      # Planos e pagamento Stripe
│   └── api/
│       └── webhooks/stripe/ # Webhook Stripe
├── lib/
│   ├── supabase/            # Clients browser + server
│   └── actions/
│       ├── auth.ts          # Login, cadastro, onboarding
│       ├── convites.ts      # Criar, enviar, aceitar convites
│       ├── chat.ts          # Mensagens e canais
│       └── stripe.ts        # Checkout e webhook
├── types/                   # Tipos TypeScript do domínio
└── middleware.ts             # Proteção de rotas
supabase/
├── migrations/001_*.sql     # Schema completo do banco
└── functions/
    └── enviar-convite/      # Edge function de email
```

## Deploy no Vercel

```bash
# Via GitHub: conectar o repositório elosescola/elos no Vercel
# Configurar as variáveis de ambiente no painel do Vercel
# Deploy automático a cada push em main
```

## Próximos módulos a implementar

- [ ] Módulo de chat completo com Supabase Realtime
- [ ] Chamada digital com notificação automática
- [ ] QR code de saída (geração e validação)
- [ ] Radar de atenção com cruzamento de dados
- [ ] Módulo de cantina e biblioteca
- [ ] IA assistente por contato (RAG + Anthropic)
- [ ] App PWA (mobile)
