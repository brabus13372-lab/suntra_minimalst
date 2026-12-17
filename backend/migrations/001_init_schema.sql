-- Suntra Platform — Initial Schema (13 core tables)
-- Idempotent migration compatible with both pgvector/pgvector:pg16 and PostgreSQL 17 without pgvector.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Organizations (tenants)
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    inn TEXT NOT NULL,
    contract_number TEXT NOT NULL,
    contract_status TEXT NOT NULL DEFAULT 'active',
    contour_type TEXT NOT NULL DEFAULT 'cloud-ru-152',
    monthly_token_limit BIGINT NOT NULL DEFAULT 5000000,
    log_retention_days INTEGER NOT NULL DEFAULT 90,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Users
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL,
    role_label TEXT NOT NULL DEFAULT '',
    totp_secret TEXT,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Agents
CREATE TABLE IF NOT EXISTS agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    profile_code TEXT NOT NULL DEFAULT 'sales-b2b',
    profile_short_label TEXT NOT NULL DEFAULT '',
    profile_tagline TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    version TEXT NOT NULL DEFAULT 'v1.0',
    status TEXT NOT NULL DEFAULT 'active',
    role_summary TEXT NOT NULL DEFAULT '',
    functions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    hard_limits_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    kpi_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    model_routing_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    privacy_policy_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Agent versions
CREATE TABLE IF NOT EXISTS agent_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    version TEXT NOT NULL,
    config_json JSONB NOT NULL,
    model_routing_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    changelog TEXT NOT NULL DEFAULT '',
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Agent cases (escalation & scenario routing rules)
CREATE TABLE IF NOT EXISTS agent_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    trigger_description TEXT NOT NULL,
    behavior_instructions TEXT NOT NULL,
    escalation_action TEXT NOT NULL,
    target_model_tier TEXT NOT NULL DEFAULT 'smart',
    hit_count INTEGER NOT NULL DEFAULT 0,
    sample_prompts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (agent_id, code)
);

-- 6. Channel connections (credentials always encrypted at rest)
CREATE TABLE IF NOT EXISTS channel_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    external_id TEXT,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'channel',
    channel_type TEXT NOT NULL,
    protocol TEXT NOT NULL DEFAULT '',
    credentials_encrypted TEXT NOT NULL,
    access_mode TEXT NOT NULL DEFAULT 'read-only',
    status TEXT NOT NULL DEFAULT 'online',
    last_healthcheck_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Conversations
CREATE TABLE IF NOT EXISTS conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    external_id TEXT,
    channel_type TEXT NOT NULL,
    external_chat_id TEXT NOT NULL,
    contact_display_name TEXT NOT NULL,
    contact_meta TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'resolved_by_ai',
    primary_case_code TEXT NOT NULL DEFAULT 'CASE-01',
    primary_case_title TEXT NOT NULL DEFAULT '',
    tags TEXT[] NOT NULL DEFAULT '{}'::text[],
    sentiment TEXT NOT NULL DEFAULT 'neutral',
    summary TEXT,
    preview TEXT NOT NULL DEFAULT '',
    display_updated_at TEXT NOT NULL DEFAULT '',
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Messages
CREATE TABLE IF NOT EXISTS messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    external_id TEXT,
    role TEXT NOT NULL,
    author TEXT NOT NULL,
    display_timestamp TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    redacted_content TEXT,
    trace_json JSONB,
    approval_status TEXT NOT NULL DEFAULT 'not_required',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Feedback tickets
CREATE TABLE IF NOT EXISTS feedback_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    author_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    issue_type TEXT NOT NULL,
    comment TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    resolved_version TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. Knowledge chunks (uses pgvector if installed/available, else DOUBLE PRECISION[])
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
        CREATE EXTENSION IF NOT EXISTS vector;
        CREATE TABLE IF NOT EXISTS knowledge_chunks (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
            agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
            source_name TEXT NOT NULL,
            chunk_text TEXT NOT NULL,
            embedding vector(1536),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
    ELSE
        CREATE TABLE IF NOT EXISTS knowledge_chunks (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
            agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
            source_name TEXT NOT NULL,
            chunk_text TEXT NOT NULL,
            embedding DOUBLE PRECISION[],
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
    END IF;
END $$;

-- 11. Audit logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    actor_type TEXT NOT NULL,
    actor_id TEXT NOT NULL,
    action TEXT NOT NULL,
    target_id TEXT,
    ip_address TEXT,
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. User invites
CREATE TABLE IF NOT EXISTS user_invites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL,
    token_hash TEXT UNIQUE NOT NULL,
    invited_by UUID,
    expires_at TIMESTAMPTZ NOT NULL,
    accepted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. Refresh tokens
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for tenant scoping and query performance
CREATE INDEX IF NOT EXISTS idx_users_org_id ON users (organization_id);
CREATE INDEX IF NOT EXISTS idx_agents_org_id ON agents (organization_id);
CREATE INDEX IF NOT EXISTS idx_agent_versions_org_agent ON agent_versions (organization_id, agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_cases_org_agent ON agent_cases (organization_id, agent_id);
CREATE INDEX IF NOT EXISTS idx_channel_connections_org_id ON channel_connections (organization_id);
CREATE INDEX IF NOT EXISTS idx_channel_connections_agent_id ON channel_connections (agent_id);
CREATE INDEX IF NOT EXISTS idx_conversations_org_updated ON conversations (organization_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_agent_id ON conversations (agent_id);
CREATE INDEX IF NOT EXISTS idx_messages_org_id ON messages (organization_id);
CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_feedback_tickets_org_created ON feedback_tickets (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_tickets_conv_id ON feedback_tickets (conversation_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_org_agent ON knowledge_chunks (organization_id, agent_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created ON audit_logs (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_invites_org_id ON user_invites (organization_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_org_id ON refresh_tokens (organization_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens (user_id);
