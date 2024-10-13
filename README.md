# StrataPay

Multi-tenant SaaS billing platform with per-tenant schema isolation, prorated plan transitions, and Stripe-powered subscription management.

Built because existing billing platforms either don't handle multi-tenancy well, or charge you enterprise prices to do what should be table stakes.

## What's in the box

- **Tenant isolation** — shared schema with RLS for most tenants, dedicated schemas for enterprise. Routing happens at the connection level via `search_path`, not query params.
- **Proration engine** — handles mid-cycle upgrades/downgrades with proper credit/charge calculations. All money math uses `decimal.js` (no floating point).
- **Stripe integration** — subscription lifecycle, invoicing, webhook processing with idempotency via event ID deduplication.
- **Webhook system** — tenants register endpoints, we deliver events with exponential backoff and a dead letter queue.
- **Audit trail** — every mutation logged with actor, old/new values, and metadata.

## Stack

| Layer | Tech |
|-------|------|
| Backend | NestJS, TypeScript (strict), Prisma |
| Frontend | Next.js 14 (App Router), Tailwind, shadcn/ui |
| Database | PostgreSQL 16 with RLS |
| Cache/Queue | Redis 7, BullMQ |
| Payments | Stripe |
| Infra | Docker, GitHub Actions |

## Getting started

```bash
# clone and install
git clone <repo-url> && cd stratapay
npm install

# start postgres + redis
docker-compose up -d postgres redis

# copy env and run migrations
cp .env.example .env
npx prisma migrate dev --schema=apps/api/prisma/schema.prisma
npx prisma db seed --schema=apps/api/prisma/schema.prisma

# run both apps
npm run dev:api   # http://localhost:4000
npm run dev:web   # http://localhost:3000
```

Or just run everything in Docker:

```bash
docker-compose up
```

## Project structure

```
stratapay/
├── apps/
│   ├── api/          # NestJS backend
│   └── web/          # Next.js frontend
├── packages/
│   └── shared/       # Types, constants, validation
├── docs/             # Architecture decisions & design docs
└── docker-compose.yml
```

## API health check

```
GET /api/v1/health → { "status": "ok", "timestamp": "..." }
```

## Seed accounts

| Email | Role | Tenant | Password |
|-------|------|--------|----------|
| admin@stratapay.dev | Super Admin | Platform | password123 |
| admin@acme.com | Tenant Admin | Acme Corp (Starter) | password123 |
| dev@acme.com | Member | Acme Corp | password123 |
| cto@globex.com | Tenant Admin | Globex (Enterprise, dedicated) | password123 |
| founder@coolstartup.io | Tenant Admin | Cool Startup (Free) | password123 |

## Known Issues / Roadmap

- [ ] RLS bypass for super admin role needs proper implementation — currently relies on session variable toggling
- [ ] No rate limiting on API endpoints yet
- [ ] Frontend is a shell — dashboard pages are Phase 2+
- [ ] BullMQ workers not wired up yet (Phase 3)
- [ ] Need to add `pg_cron` or similar for cleaning up expired `ProcessedStripeEvent` rows

## License

MIT
