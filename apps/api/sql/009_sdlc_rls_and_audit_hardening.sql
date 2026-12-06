-- Migration 009: Kernel RLS Hardening, Non-Superuser App Role, API Key Resolver, and Hash-Chained Immutable Audit Trail

-- 1. Migration tracking table
CREATE TABLE IF NOT EXISTS schema_migrations (
  filename text PRIMARY KEY,
  checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Dedicated non-superuser, NOBYPASSRLS application runtime role
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'raghub_app') THEN
    CREATE ROLE raghub_app LOGIN PASSWORD 'raghub-app-password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  ELSE
    ALTER ROLE raghub_app NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;

  IF current_user <> 'raghub_app' THEN
    EXECUTE format('GRANT raghub_app TO %I', current_user);
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO raghub_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO raghub_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO raghub_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO raghub_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO raghub_app;

-- 3. Tighten Row-Level Security policies with NULLIF guard, explicit WITH CHECK, and FORCE ROW LEVEL SECURITY
DROP POLICY IF EXISTS document_tenant_scope ON documents;
CREATE POLICY document_tenant_scope ON documents
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS chunk_tenant_scope ON document_chunks;
CREATE POLICY chunk_tenant_scope ON document_chunks
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
ALTER TABLE document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS audit_tenant_scope ON audit_events;
CREATE POLICY audit_tenant_scope ON audit_events
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS api_keys_tenant_scope ON api_keys;
CREATE POLICY api_keys_tenant_scope ON api_keys
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS webhooks_tenant_scope ON webhooks;
CREATE POLICY webhooks_tenant_scope ON webhooks
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
ALTER TABLE webhooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhooks FORCE ROW LEVEL SECURITY;

-- 4. SECURITY DEFINER API key lookup so forced RLS on api_keys does not break Bearer key resolution
CREATE OR REPLACE FUNCTION resolve_api_key_by_hash(p_key_hash text)
RETURNS TABLE (
  id uuid,
  tenant_id uuid,
  name text,
  scopes text[],
  created_by uuid,
  user_email text,
  user_role text,
  user_approval_status text,
  tenant_approval_status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_key_id uuid;
BEGIN
  SELECT k.id INTO v_key_id
  FROM api_keys k
  JOIN tenants t ON t.id = k.tenant_id
  WHERE k.key_hash = p_key_hash
    AND k.revoked = false
    AND (k.expires_at IS NULL OR k.expires_at > now())
    AND t.approval_status = 'approved'
  LIMIT 1;

  IF v_key_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE api_keys SET last_used_at = now() WHERE api_keys.id = v_key_id;

  RETURN QUERY
  SELECT
    k.id,
    k.tenant_id,
    k.name,
    k.scopes,
    k.created_by,
    u.email,
    u.role,
    u.approval_status,
    t.approval_status
  FROM api_keys k
  JOIN tenants t ON t.id = k.tenant_id
  LEFT JOIN users u ON u.id = k.created_by
  WHERE k.id = v_key_id;
END;
$$;

REVOKE ALL ON FUNCTION resolve_api_key_by_hash(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_api_key_by_hash(text) TO raghub_app;

-- 5. Cryptographic hash-chained immutable audit events
ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS prev_hash text;
ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS event_hash text;
CREATE INDEX IF NOT EXISTS idx_audit_events_tenant_id_seq ON audit_events (tenant_id, id);

CREATE OR REPLACE FUNCTION compute_audit_event_hash(
  p_prev_hash text,
  p_tenant_id uuid,
  p_actor_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_metadata jsonb,
  p_created_at timestamptz
)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT encode(
    digest(
      concat_ws(
        '|',
        COALESCE(p_prev_hash, repeat('0', 64)),
        p_tenant_id::text,
        COALESCE(p_actor_id::text, ''),
        p_action,
        p_entity_type,
        COALESCE(p_entity_id, ''),
        COALESCE(p_metadata, '{}'::jsonb)::text,
        to_char(COALESCE(p_created_at, now()) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
      ),
      'sha256'
    ),
    'hex'
  );
$$;

-- Backfill existing rows before activating the immutability trigger
DROP TRIGGER IF EXISTS audit_events_immutable_guard ON audit_events;
DO $$
DECLARE
  r RECORD;
  v_prev text;
  v_curr_tenant uuid := NULL;
  v_hash text;
BEGIN
  FOR r IN
    SELECT id, tenant_id, actor_id, action, entity_type, entity_id, metadata, created_at, event_hash
    FROM audit_events
    ORDER BY tenant_id, id
  LOOP
    IF v_curr_tenant IS DISTINCT FROM r.tenant_id THEN
      v_curr_tenant := r.tenant_id;
      v_prev := repeat('0', 64);
    END IF;

    IF r.event_hash IS NULL THEN
      v_hash := compute_audit_event_hash(v_prev, r.tenant_id, r.actor_id, r.action, r.entity_type, r.entity_id, r.metadata, r.created_at);
      UPDATE audit_events
      SET prev_hash = v_prev,
          event_hash = v_hash
      WHERE id = r.id;
      v_prev := v_hash;
    ELSE
      v_prev := r.event_hash;
    END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION audit_events_chain_before_insert()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_prev_hash text;
BEGIN
  NEW.created_at := COALESCE(NEW.created_at, now());
  NEW.metadata := COALESCE(NEW.metadata, '{}'::jsonb);

  PERFORM pg_advisory_xact_lock(hashtext(NEW.tenant_id::text));

  SELECT event_hash INTO v_prev_hash
  FROM audit_events
  WHERE tenant_id = NEW.tenant_id
  ORDER BY id DESC
  LIMIT 1;

  NEW.prev_hash := COALESCE(v_prev_hash, repeat('0', 64));
  NEW.event_hash := compute_audit_event_hash(
    NEW.prev_hash,
    NEW.tenant_id,
    NEW.actor_id,
    NEW.action,
    NEW.entity_type,
    NEW.entity_id,
    NEW.metadata,
    NEW.created_at
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_events_chain_insert ON audit_events;
CREATE TRIGGER audit_events_chain_insert
  BEFORE INSERT ON audit_events
  FOR EACH ROW
  EXECUTE FUNCTION audit_events_chain_before_insert();

CREATE OR REPLACE FUNCTION audit_events_block_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only; % operations are prohibited by compliance policy', TG_OP;
END;
$$;

CREATE TRIGGER audit_events_immutable_guard
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW
  EXECUTE FUNCTION audit_events_block_mutation();

REVOKE UPDATE, DELETE ON audit_events FROM raghub_app;
