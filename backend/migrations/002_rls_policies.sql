-- Suntra Platform — Row-Level Security (RLS) & Non-Superuser Application Role
-- Idempotent migration enforcing tenant isolation across all 13 tables.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'suntra_app') THEN
        CREATE ROLE suntra_app
            NOSUPERUSER
            NOCREATEDB
            NOCREATEROLE
            NOBYPASSRLS
            LOGIN
            PASSWORD 'suntra_app_local_pass';
    END IF;
END $$;

GRANT USAGE ON SCHEMA public TO suntra_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO suntra_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO suntra_app;

-- 1. organizations (isolated by id)
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON organizations;
CREATE POLICY tenant_isolation ON organizations
    FOR ALL
    TO suntra_app
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR id = NULLIF(current_setting('app.org_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR id = NULLIF(current_setting('app.org_id', true), '')::uuid
    );

-- 2-13. Tenant-scoped tables (isolated by organization_id)
DO $$
DECLARE
    tbl TEXT;
    tenant_tables TEXT[] := ARRAY[
        'users',
        'agents',
        'agent_versions',
        'agent_cases',
        'channel_connections',
        'conversations',
        'messages',
        'feedback_tickets',
        'knowledge_chunks',
        'audit_logs',
        'user_invites',
        'refresh_tokens'
    ];
BEGIN
    FOREACH tbl IN ARRAY tenant_tables LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', tbl);
        EXECUTE format(
            'CREATE POLICY tenant_isolation ON %I FOR ALL TO suntra_app '
            'USING (current_setting(''app.bypass_rls'', true) = ''on'' OR organization_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid) '
            'WITH CHECK (current_setting(''app.bypass_rls'', true) = ''on'' OR organization_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid)',
            tbl
        );
    END LOOP;
END $$;
