# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `2.5.x` (main) | ✅ Active security maintenance |
| `< 2.5.0` | ❌ Upgrade recommended |

## Security Architecture Summary

RAG Hub Enterprise enforces defense-in-depth across five control layers:

1. **Non-Superuser Kernel Row-Level Security (RLS):**
   - Tenant-scoped tables (`documents`, `document_chunks`, `audit_events`, `api_keys`, `webhooks`) enable `FORCE ROW LEVEL SECURITY` with `NULLIF(current_setting('app.tenant_id', true), '')::uuid` predicates (`USING` and `WITH CHECK`).
   - All tenant queries execute inside a transaction running under the unprivileged `raghub_app` role (`NOSUPERUSER`, `NOBYPASSRLS`).
2. **Live Session & API Key Re-Validation:**
   - JWTs are signed with `HS256` and require an explicit 32+ character `JWT_SECRET` in production (startup fails fast otherwise).
   - Every authenticated request re-validates user/tenant approval status, role, and department memberships from PostgreSQL (`auth.ts`), eliminating stale privilege windows.
   - API keys (`rh_live_...`) are stored only as SHA-256 hashes, resolved via `SECURITY DEFINER` function `resolve_api_key_by_hash`, and strictly checked for required scopes (`rag:query`, `documents:read`, `documents:write`).
3. **Least-Privilege RBAC:**
   - Enforced uniformly in API middleware (`requireCapability`), UI controls, and documentation (`member` is query/read-only; `auditor` is strictly read-only compliance/observability; `department_admin` manages assigned departments; `tenant_admin` manages tenant governance).
4. **Tamper-Evident Append-Only Audit Trail:**
   - `audit_events` enforces continuous per-tenant SHA-256 hash chaining (`prev_hash`, `event_hash`) inside `BEFORE INSERT` triggers and blocks `UPDATE`/`DELETE` mutations at the database engine level.
5. **SSRF, Upload, & Transport Protections:**
   - Outbound webhooks enforce HTTPS, block private/loopback/link-local IPs and DNS resolution to internal networks, and sign payloads with HMAC-SHA256 (`X-RagHub-Signature-256`).
   - File uploads sanitize filenames and validate binary file signatures (`%PDF-`, OOXML ZIP `PK`, valid JSON) before parsing.
   - Nginx serves strict security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy`, `Referrer-Policy`) across both HTML and cached static asset routes.

## Reporting a Vulnerability

Please report security vulnerabilities responsibly via **enterprise.raghub@gmail.com** or refer to `/.well-known/security.txt` (RFC 9116). Do not disclose suspected vulnerabilities in public issues prior to remediation coordination.
