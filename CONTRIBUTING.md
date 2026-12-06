# Contributing & SDLC Engineering Guide

This repository follows a full Software Development Life Cycle (SDLC) with automated static analysis, unit tests, live PostgreSQL RLS integration tests, and container build verification.

## Local Setup

1. **Install dependencies:**
   ```bash
   npm ci
   ```
2. **Configure environment:**
   ```bash
   cp .env.example .env
   ```
3. **Start PostgreSQL + pgvector and initialize schema:**
   ```bash
   npm run db:up
   npm run db:migrate
   npm run db:seed
   ```
4. **Start API & Web dev servers:**
   ```bash
   npm run dev
   ```

## Engineering & SDLC Standards

- **Modularity & SRP:** Place API routes in `apps/api/src/routes/`, shared business services in `apps/api/src/services/`, and frontend features in `apps/web/src/features/`. Avoid monolithic route/component files.
- **Database Migrations:** Add sequential numbered SQL files under `apps/api/sql/` (e.g., `010_*.sql`) and register them in `docker-compose.yml` if fresh container init needs them. All migrations are tracked in `schema_migrations` by `apps/api/src/migrate.ts`.
- **No Silent Auth/Error Fallbacks:** Never swallow `401`/`403`/`5xx` responses into mock state. Offline demo simulation (`apps/web/src/sandbox-store.ts`) must remain strictly opt-in.
- **RBAC Parity:** Any change to role permissions must update `apps/api/src/security.ts`, `apps/web/src/lib/rbac.ts`, `apps/api/src/openapi.ts`, and documentation together.

## Verification Gates (Required Before PR Merge)

```bash
npm run lint
npm run build
npm test
npm run test:integration   # requires PostgreSQL + pgvector running
```
