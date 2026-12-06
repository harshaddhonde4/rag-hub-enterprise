# ADR 0003: Explicit-Only Offline Sandbox & Least-Privilege RBAC Alignment

- **Status:** Accepted
- **Date:** 2026-11-29

## Context
1. Uncommitted frontend fallback logic silently switched `sessionStorage` to an in-memory mock (`sandbox-store.ts`) on `401`, `404`, or `5xx` errors, bypassing password verification and creating false confidence during failures.
2. Role permissions across `README.md`, `docs/ENTERPRISE_PLATFORM_DOCUMENTATION.md`, frontend UI tables, and Express endpoints contradicted one another (`member` upload/delete and `auditor` query permissions).

## Decision
1. Restrict offline demo simulation (`sandbox-store.ts`) to explicit user opt-in ("Launch Offline Demo Sandbox" button or `?demo=sandbox`) with visible sandbox indicator banner and real credential validation in live mode.
2. Standardize on canonical Least-Privilege RBAC across API middleware (`requireCapability`), React UI (`canUserPerform` / `isTabAllowed`), and all docs:
   - `member`: query/read/analyze assigned departments (no upload or delete).
   - `department_admin`: query, upload, analyze, and delete within assigned departments.
   - `auditor`: strictly read-only documents, audit trail, and SRE observability.
   - `tenant_admin`: full tenant governance, user/department approvals, developer keys/webhooks, and audit exports.

## Consequences
- Authentication errors always fail transparently and securely.
- UI controls, API enforcement, OpenAPI spec, and documentation share one consistent RBAC contract.
