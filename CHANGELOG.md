# Changelog

All notable changes to this project will be documented in this file following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Semantic Versioning.

## [2.5.0] - 2026-11-29

### Added
- **Non-Superuser Kernel RLS Enforcement (`009_sdlc_rls_and_audit_hardening.sql`):** Created `raghub_app` (`NOSUPERUSER`, `NOBYPASSRLS`) runtime role, enabled `FORCE ROW LEVEL SECURITY`, added `NULLIF(..., '')` and explicit `WITH CHECK` predicates, and added `SECURITY DEFINER` `resolve_api_key_by_hash()`.
- **True Hash-Chained Immutable Audit Trail:** Added `prev_hash`, `event_hash`, PostgreSQL `BEFORE INSERT` chain trigger with per-tenant advisory locking, `BEFORE UPDATE OR DELETE` immutability trigger, and cryptographic chain + binary Merkle root verification (`POST /api/audit/verify`).
- **Modular Backend & Frontend Architecture:** Split `apps/api/src/index.ts` into `config.ts`, `logger.ts`, `metrics.ts`, `security.ts`, `openapi.ts`, `services/`, `routes/`, `app.ts`, and `migrate.ts`. Split `apps/web/src/main.tsx` into `types/`, `lib/`, `components/ui/`, and `features/`.
- **Real Endpoint Implementations:** Replaced simulated boundary probe, webhook test, static SRE telemetry, and static OpenAPI snippet with live `POST /api/simulator/probe`, SSRF-guarded HMAC-SHA256 webhook delivery, real DB/pgvector/process `/api/system/health-telemetry`, `/metrics`, and `/api/openapi.json`.
- **SDLC Tooling & Testing:** Added ESLint + Prettier config, tracked migration runner (`migrate.ts`), unit tests (`apps/api/test/security.test.ts`, `apps/web/test/web.test.tsx`), live PostgreSQL RLS integration suite (`apps/api/test/integration/rls-and-api.test.ts`), `SECURITY.md`, `CONTRIBUTING.md`, ADRs, and multi-job CI workflow.

### Security & Fixed
- Removed silent `401`/`404`/`5xx` fallback into `sandbox-store.ts` in `apps/web` (offline sandbox is now strictly explicit opt-in and validates demo passwords).
- Enforced live DB user/department re-validation on every JWT request and API key scope enforcement (`rag:query`, `documents:read`, `documents:write`).
- Fixed RBAC inconsistencies across API, UI, and docs (`member` is query/analyze-only; `auditor` is read-only compliance/observability).
- Fixed SQL string interpolation in user approval, `id::text ORDER BY` lexicographical sorting bug in audit queries, CSV formula injection in exports, Invalid Date bug in Markdown exports, and Nginx security header inheritance across asset locations.
- Hardened `docker/api.Dockerfile` (`USER node`, pruned prod `node_modules`, `HEALTHCHECK`) and `docker/nginx.conf` (CSP + `/api/` proxy).

## [2.4.0] - 2026-10-05
- Added Developer Center (API keys & webhooks), SRE observability panel, and public portal SPA routing.
