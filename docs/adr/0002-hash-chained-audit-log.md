# ADR 0002: Database-Enforced Hash-Chained Append-Only Audit Log

- **Status:** Accepted
- **Date:** 2026-11-29

## Context
Previously, `POST /api/audit/verify` hashed only the row count (`sha256(tenantId + total)`), which could not detect retroactive tampering with event payloads, timestamps, or actions.

## Decision
1. Add `prev_hash` and `event_hash` columns to `audit_events`.
2. Compute each row's SHA-256 link inside a PostgreSQL `BEFORE INSERT` trigger using a per-tenant `pg_advisory_xact_lock` so concurrent transactions serialize cleanly without chain forks.
3. Enforce append-only semantics via `BEFORE UPDATE OR DELETE` trigger (`audit_events_immutable_guard`) and `REVOKE UPDATE, DELETE ON audit_events FROM raghub_app`.
4. Verify full chain linkage (`prev_hash` + `compute_audit_event_hash(...)`) and compute a binary SHA-256 Merkle root in `POST /api/audit/verify`.

## Consequences
- Any modification to historical audit records is blocked by PostgreSQL triggers and immediately detected as `TAMPER_DETECTED` if forced by superuser maintenance.
