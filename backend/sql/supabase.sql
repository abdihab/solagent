-- SOLAGENT Supabase Migration Script
-- Safe to run directly inside Supabase Dashboard -> SQL Editor (also auto-applied by backend on boot).

CREATE TABLE IF NOT EXISTS public.agents (
  id TEXT PRIMARY KEY,
  agent_slug TEXT NOT NULL,
  name TEXT NOT NULL,
  purpose TEXT NOT NULL,
  behavior_prompt TEXT NOT NULL,
  owner_wallet TEXT NOT NULL,
  agent_pda TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  nonce BIGINT NOT NULL DEFAULT 0,
  on_chain_registered BOOLEAN NOT NULL DEFAULT FALSE,
  registration_tx_signature TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agents_owner ON public.agents (owner_wallet);

CREATE TABLE IF NOT EXISTS public.permission_policies (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL UNIQUE REFERENCES public.agents(id) ON DELETE CASCADE,
  permission_pda TEXT NOT NULL,
  allowed_programs_json JSONB NOT NULL,
  allowed_instructions_json JSONB NOT NULL,
  max_lamports_per_tx BIGINT NOT NULL,
  max_daily_txs INTEGER NOT NULL,
  daily_tx_count INTEGER NOT NULL DEFAULT 0,
  daily_window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  require_user_approval BOOLEAN NOT NULL DEFAULT TRUE,
  on_chain_synced BOOLEAN NOT NULL DEFAULT FALSE,
  last_sync_signature TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.action_proposals (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  owner_wallet TEXT NOT NULL,
  nonce BIGINT NOT NULL,
  proposal_pda TEXT NOT NULL,
  execution_pda TEXT NOT NULL,
  task_prompt TEXT NOT NULL,
  target_program TEXT NOT NULL,
  instruction_type TEXT NOT NULL,
  lamports BIGINT NOT NULL DEFAULT 0,
  recipient_address TEXT,
  memo_text TEXT,
  explanation TEXT NOT NULL,
  risk_summary TEXT NOT NULL,
  summary_hash TEXT NOT NULL,
  provider_used TEXT NOT NULL,
  execution_mode TEXT NOT NULL DEFAULT 'devnet_native',
  parameters_json JSONB NOT NULL,
  permission_checks_json JSONB NOT NULL,
  status TEXT NOT NULL,
  unsigned_tx_base64 TEXT,
  recent_blockhash TEXT,
  tx_signature TEXT UNIQUE,
  explorer_url TEXT,
  rejection_reason TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ,
  executed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_proposals_agent ON public.action_proposals (agent_id);
CREATE INDEX IF NOT EXISTS idx_proposals_owner ON public.action_proposals (owner_wallet);
CREATE INDEX IF NOT EXISTS idx_proposals_status ON public.action_proposals (status);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  proposal_id TEXT,
  event_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  tx_signature TEXT,
  explorer_url TEXT,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_agent ON public.activity_logs (agent_id);
CREATE INDEX IF NOT EXISTS idx_activity_created ON public.activity_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS public.system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Lock down direct unauthenticated PostgREST access while allowing backend service role / postgres connections.
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permission_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
