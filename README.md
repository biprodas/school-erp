# School ERP

[![XERJ Corpus Hub contributor](https://hub.xerj.org/contributors/biprodas/badge.svg)](https://hub.xerj.org/contributors/biprodas)

Monorepo for a school administration platform: admissions, academics, people (students, parents, staff), finance, campus services, communication, and reporting. The UI is a Next.js dashboard with a configurable sidebar; the API layer is NestJS.

## Repository layout

| Path | Description |
|------|--------------|
| `frontend/` | Next.js App Router app (dashboard, marketing pages, shared UI) |
| `backend/` | NestJS HTTP API |
| `doc/` | Product docs — menu IA, features |

## Prerequisites

- **Node.js** (LTS recommended) and **npm**
- **Docker** with Compose v2 (for local infrastructure)

## Local infrastructure

`docker-compose.yml` at the repo root runs the services the apps depend on (the apps themselves still run on the host). From the repo root (no `npm install` needed):

```bash
npm run infra:up      # core: Postgres, Redis, RustFS, Mailpit
npm run infra:tools   # admin UIs too: pgweb, RedisInsight, Bull Board (compose profile `tools`)
npm run infra:ps      # status / health
npm run infra:logs    # follow logs
npm run infra:down    # stop everything, keep data
npm run infra:reset   # stop and wipe all data
```

| Service | URL / port | Credentials |
|---------|------------|-------------|
| PostgreSQL 17 | `localhost:5433` (db `school_erp`) | `postgres` / `postgres` |
| pgweb (`infra:tools`) | http://localhost:8081 | no login; connected to `school_erp` |
| Redis 7 | `localhost:6379` | none |
| RedisInsight (`infra:tools`) | http://localhost:5540 | none; Redis pre-registered |
| Bull Board (`infra:tools`) | http://localhost:3001 | none; shows the BullMQ queues |
| RustFS (S3) | S3 API `localhost:9000`, console http://localhost:9001 (bucket `school-erp`) | `rustfsadmin` / `rustfsadmin` |
| Mailpit | SMTP `localhost:1025`, UI http://localhost:8025 | any |

Postgres uses host port 5433 so it can coexist with a native Postgres on 5432; set `DB_PORT=5433` in `backend/.env.development`. To change any port or credential, copy `.env.docker.example` to `.env` in the repo root.

## Frontend

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) (default Next.js port).

Other scripts: `npm run build`, `npm run start`, `npm run lint`.

**Stack (high level):** Next.js 16, React 19, Tailwind CSS v4, shadcn-style UI (radix-ui), TanStack Query.

## Backend

```bash
cd backend
npm install
npm run start:dev
```

Other scripts: `npm run build`, `npm run start`, `npm run start:prod`, `npm test`, `npm run lint`.

Database: `npm run db:migrate` applies migrations, and `npm run db:seed:core` seeds the dev platform accounts. See [backend/README.md](backend/README.md#database-migrations) for the migration workflow, the RLS rules for new tenanted tables, production steps and how to add seeders.

**Stack:** NestJS 11.

## Documentation

- **[PRD](doc/prd.md)** — product requirements and feature scope.

## License

See [LICENSE](LICENSE) in the repository root.
