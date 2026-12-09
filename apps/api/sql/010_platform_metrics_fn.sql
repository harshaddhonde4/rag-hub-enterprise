-- Migration 010: Scoped SECURITY DEFINER aggregate function for Platform Superadmin metrics across tenants
CREATE OR REPLACE FUNCTION get_platform_document_counts()
RETURNS TABLE (tenant_id uuid, document_count int)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT d.tenant_id, count(*)::int AS document_count
  FROM documents d
  GROUP BY d.tenant_id;
$$;

REVOKE ALL ON FUNCTION get_platform_document_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_platform_document_counts() TO raghub_app;
