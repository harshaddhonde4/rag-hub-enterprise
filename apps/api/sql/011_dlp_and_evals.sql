-- Migration 011: Enterprise Ingestion DLP Metadata & AI Trust Telemetry
ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS dlp_mode text NOT NULL DEFAULT 'redact' CHECK (dlp_mode IN ('redact', 'audit', 'strict')),
  ADD COLUMN IF NOT EXISTS dlp_redactions_count int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dlp_findings jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS audit_events_tenant_action_created_idx
  ON audit_events (tenant_id, action, created_at DESC);
