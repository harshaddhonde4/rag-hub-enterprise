# ADR 0001: Non-Superuser Role & Forced PostgreSQL Row-Level Security

- **Status:** Accepted
- **Date:** 2026-11-29

## Context
Previously, the API connected to PostgreSQL as the table owner/superuser (`raghub`). In PostgreSQL, superusers and table owners bypass Row-Level Security (RLS) policies by default, meaning RLS policies on `documents`, `document_chunks`, and `audit_events` did not protect against un-scoped queries if an application bug occurred.

## Decision
1. Introduce dedicated runtime role `raghub_app` (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`) in `009_sdlc_rls_and_audit_hardening.sql`.
2. Enable `FORCE ROW LEVEL SECURITY` on all tenant-isolated tables (`documents`, `document_chunks`, `audit_events`, `api_keys`, `webhooks`) with `NULLIF(current_setting('app.tenant_id', true), '')::uuid` in both `USING` and `WITH CHECK`.
3. Enforce `SET LOCAL ROLE raghub_app` inside `inTenantTransaction()` in `apps/api/src/db.ts`, and expose `resolve_api_key_by_hash()` as `SECURITY DEFINER` so Bearer key lookup works cleanly without weakening `api_keys` RLS.

## Consequences
- Cross-tenant reads and writes fail closed at the PostgreSQL storage engine layer, even when local tooling connects via the owner DSN.
- All integration tests verify `current_user = 'raghub_app'`, `usesuper = false`, and `0` rows returned without valid `app.tenant_id`.
