# StrataPay

StrataPay solves the two hardest problems in SaaS infrastructure: **multi-tenant data isolation that actually scales**, and **proration math that doesn't silently eat money**.

Most billing platforms treat multi-tenancy as an afterthought — bolt on some `WHERE tenant_id = ?` clauses and call it done. StrataPay takes a different approach: hybrid isolation with schema-level routing, where small tenants share a schema (protected by PostgreSQL RLS) and enterprise tenants get their own schema, transparently switched via `search_path` at the connection level. No query params, no middleware hacks, no leaky abstractions.

The proration engine is equally opinionated. Instead of trusting Stripe's black-box proration, we compute credit/charge amounts ourselves using `decimal.js`, record every cent in a PlanTransition audit trail, and then tell Stripe "charge exactly this, don't prorate." The result: billing displays that match invoices that match bank statements.

## What makes this interesting

- **Hybrid tenant isolation** — RLS for shared tenants, `SET LOCAL search_path` for dedicated schemas. Same Prisma client, same connection pool, different isolation guarantees. See [docs/MULTI_TENANCY.md](docs/MULTI_TENANCY.md).
- **Deterministic proration** — all money math is `decimal.js` with `ROUND_HALF_UP`. Credit and charge are rounded independently, then composed. No floating point anywhere in the money path. See [docs/BILLING_ENGINE.md](docs/BILLING_ENGINE.md).
- **Stripe-first atomicity** — plan changes hit Stripe before the DB. If Stripe fails, nothing happened. If DB fails after Stripe, we revert the Stripe subscription and mark the transition `ROLLED_BACK`.
- **Webhook delivery with DLQ** — tenants register endpoints, events are delivered with exponential backoff. Failed deliveries land in a dead letter queue for retry.
- **Full audit trail** — every mutation is logged with actor, old/new values, entity context. The interceptor captures it automatically.

## Architecture

```
┌──────────────────────────────────────────────────────────┐
│                    Next.js 14 (App Router)                │
│   ┌──────────┐  ┌──────────────┐  ┌──────────────────┐  │
│   │  Admin UI │  │ Tenant Dash  │  │   Auth (Login)   │  │
│   └──────────┘  └──────────────┘  └──────────────────┘  │
└───────────────────────┬──────────────────────────────────┘
                        │ HTTP / JWT
┌───────────────────────▼──────────────────────────────────┐
│                     NestJS API                            │
│   ┌────────┐ ┌──────────┐ ┌─────────┐ ┌──────────────┐  │
│   │  Auth  │ │ Tenancy  │ │ Billing │ │  Webhooks    │  │
│   │  RBAC  │ │ Context  │ │ Prorate │ │  Audit       │  │
│   └────────┘ └────┬─────┘ └────┬────┘ └──────────────┘  │
│                   │            │                          │
│            ┌──────▼────────────▼──────┐                  │
│            │  Prisma + AsyncLocalStore │                  │
│            │  (tenant-scoped $tx)      │                  │
│            └──────────┬───────────────┘                  │
└───────────────────────┼──────────────────────────────────┘
                        │
          ┌─────────────┼─────────────┐
          ▼             ▼             ▼
   ┌────────────┐ ┌──────────┐ ┌──────────┐
   │ PostgreSQL │ │  Redis   │ │  Stripe  │
   │ 16 + RLS   │ │  7       │ │  API     │
   │            │ │ BullMQ   │ │          │
   └────────────┘ └──────────┘ └──────────┘
```

## Quick start

```bash
git clone <repo-url> && cd stratapay
npm install

# start infra
docker-compose up -d postgres redis

# setup db
cp .env.example .env
npx prisma migrate dev --schema=apps/api/prisma/schema.prisma
npx prisma db seed --schema=apps/api/prisma/schema.prisma

# run both apps
npm run dev:api   # localhost:4000
npm run dev:web   # localhost:3000
```

Or just `docker-compose up` for the full stack.

## Demo walkthrough

1. **Login as super admin** → `admin@stratapay.dev` / `password123`
2. Browse the admin console — 3 tenants on different plans, MRR chart, plan distribution
3. **Login as Acme admin** → `admin@acme.com` / `password123`
4. Check Billing — Starter plan at $29/mo, 3 invoices (Jan paid, Feb paid, Mar open)
5. Click **Change Plan** → select Pro → see proration preview (credit for unused Starter days, charge for Pro)
6. Confirm — subscription updates, toast notification, billing reflects the change
7. Check Webhooks — endpoint with delivery history, one failed delivery you can retry
8. Check Audit Log — creation events, Stripe webhook updates, expandable JSON diffs

## Stack

| Layer | Choice | Why |
|-------|--------|-----|
| Backend | NestJS + TypeScript (strict) | Decorators + DI make multi-tenancy middleware clean |
| ORM | Prisma | Type-safe queries, migration system, but raw SQL for RLS |
| Database | PostgreSQL 16 | RLS, schemas, `search_path` — the multi-tenancy trifecta |
| Cache/Queue | Redis 7 + BullMQ | Event dedup, tenant cache, webhook retry queues |
| Payments | Stripe | Subscription lifecycle, but we own the proration math |
| Frontend | Next.js 14 + shadcn/ui | App Router for route groups, Tailwind for speed |
| Infra | Docker + GitHub Actions | One `docker-compose up` for the full stack |

## Project structure

```
stratapay/
├── apps/
│   ├── api/          # NestJS — auth, tenancy, billing, webhooks, audit
│   └── web/          # Next.js — admin console + tenant dashboard
├── packages/
│   └── shared/       # Types, constants, validation schemas
├── docs/             # Architecture decisions & design docs
│   ├── MULTI_TENANCY.md   # Isolation modes, RLS, search_path routing
│   ├── BILLING_ENGINE.md  # Proration formula, state machine, edge cases
│   ├── DB_SCHEMA.md       # Full schema with indexes and constraints
│   └── ...
└── docker-compose.yml
```

## Seed accounts

| Email | Role | Tenant | Plan |
|-------|------|--------|------|
| admin@stratapay.dev | Super Admin | Platform | — |
| admin@acme.com | Tenant Admin | Acme Corp | Starter ($29/mo) |
| dev@acme.com | Member | Acme Corp | — |
| cto@globex.com | Tenant Admin | Globex Corp | Enterprise ($299/mo, dedicated) |
| founder@coolstartup.io | Tenant Admin | Cool Startup | Free |

All passwords: `password123`

## Key design decisions

- **search_path over query params** — tenant context is set at the connection level, not sprinkled through every query. This makes it impossible to forget tenant isolation in a new service method. [More →](docs/MULTI_TENANCY.md)
- **Own proration over Stripe's** — Stripe's proration is a black box with edge cases around trials, schedules, and rounding. We compute it ourselves so the UI preview matches the actual charge exactly. [More →](docs/BILLING_ENGINE.md)
- **Stripe-first atomicity** — if the payment fails, nothing changes. The reverse (DB-first) risks showing a plan the customer isn't paying for.
- **AsyncLocalStorage for tx propagation** — the tenant context interceptor starts a Prisma transaction and stores it in ALS. Any service in the call chain gets the scoped client via `prisma.$tenant`.

## Known Issues / Roadmap

- [ ] DDL propagation to dedicated schemas is manual — need to hook into Prisma's migration lifecycle or use `pg_cron`
- [ ] Expired `ProcessedStripeEvent` rows accumulate — need a cleanup job
- [ ] No email transport wired up — magic link tokens log to console in dev
- [ ] WebhookDelivery table lacks `tenantId` column — RLS policy references it but it doesn't exist on that table (dedicated schemas sidestep this)

## License

MIT
