CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  agent_slug TEXT NOT NULL,
  name TEXT NOT NULL,
  purpose TEXT NOT NULL,
  behavior_prompt TEXT NOT NULL,
  owner_wallet TEXT NOT NULL,
  agent_pda TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  nonce INTEGER NOT NULL DEFAULT 0,
  on_chain_registered INTEGER NOT NULL DEFAULT 0,
  registration_tx_signature TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agents_owner ON agents (owner_wallet);

CREATE TABLE IF NOT EXISTS permission_policies (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL UNIQUE REFERENCES agents(id) ON DELETE CASCADE,
  permission_pda TEXT NOT NULL,
  allowed_programs_json TEXT NOT NULL,
  allowed_instructions_json TEXT NOT NULL,
  max_lamports_per_tx INTEGER NOT NULL,
  max_daily_txs INTEGER NOT NULL,
  daily_tx_count INTEGER NOT NULL DEFAULT 0,
  daily_window_start TEXT NOT NULL,
  expires_at TEXT,
  require_user_approval INTEGER NOT NULL DEFAULT 1,
  on_chain_synced INTEGER NOT NULL DEFAULT 0,
  last_sync_signature TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS action_proposals (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  owner_wallet TEXT NOT NULL,
  nonce INTEGER NOT NULL,
  proposal_pda TEXT NOT NULL,
  execution_pda TEXT NOT NULL,
  task_prompt TEXT NOT NULL,
  target_program TEXT NOT NULL,
  instruction_type TEXT NOT NULL,
  lamports INTEGER NOT NULL DEFAULT 0,
  recipient_address TEXT,
  memo_text TEXT,
  explanation TEXT NOT NULL,
  risk_summary TEXT NOT NULL,
  summary_hash TEXT NOT NULL,
  provider_used TEXT NOT NULL,
  execution_mode TEXT NOT NULL DEFAULT 'devnet_native',
  parameters_json TEXT NOT NULL,
  permission_checks_json TEXT NOT NULL,
  status TEXT NOT NULL,
  unsigned_tx_base64 TEXT,
  recent_blockhash TEXT,
  tx_signature TEXT UNIQUE,
  explorer_url TEXT,
  rejection_reason TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  approved_at TEXT,
  executed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_proposals_agent ON action_proposals (agent_id);
CREATE INDEX IF NOT EXISTS idx_proposals_status ON action_proposals (status);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  proposal_id TEXT,
  event_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  tx_signature TEXT,
  explorer_url TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
