use anchor_lang::prelude::*;

pub const MAX_AGENT_ID_LEN: usize = 32;
pub const MAX_AGENT_NAME_LEN: usize = 64;
pub const MAX_AGENT_PURPOSE_LEN: usize = 256;
pub const MAX_ALLOWED_PROGRAMS: usize = 8;
pub const MAX_ALLOWED_INSTRUCTIONS: usize = 16;
pub const MAX_INSTRUCTION_TYPE_LEN: usize = 32;
pub const SECONDS_PER_DAY: i64 = 86_400;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum AgentStatus {
    Active,
    Paused,
    Revoked,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum ProposalStatus {
    Pending,
    Approved,
    Rejected,
    Executed,
    Expired,
}

/// Deterministic PDA: seeds = [b"agent", owner.key().as_ref(), agent_id.as_bytes()]
#[account]
#[derive(InitSpace)]
pub struct AgentAccount {
    pub owner: Pubkey,
    #[max_len(32)]
    pub agent_id: String,
    #[max_len(64)]
    pub name: String,
    #[max_len(256)]
    pub purpose: String,
    pub status: AgentStatus,
    pub nonce: u64,
    pub total_proposals: u64,
    pub total_executed: u64,
    pub total_rejected: u64,
    pub created_at: i64,
    pub updated_at: i64,
    pub bump: u8,
}

/// Deterministic PDA: seeds = [b"permission", agent.key().as_ref()]
#[account]
#[derive(InitSpace)]
pub struct PermissionPolicy {
    pub agent: Pubkey,
    pub owner: Pubkey,
    #[max_len(8)]
    pub allowed_programs: Vec<Pubkey>,
    #[max_len(16, 32)]
    pub allowed_instructions: Vec<String>,
    pub max_lamports_per_tx: u64,
    pub max_daily_txs: u16,
    pub daily_tx_count: u16,
    pub daily_window_start: i64,
    pub expires_at: i64,
    pub require_user_approval: bool,
    pub updated_at: i64,
    pub bump: u8,
}

/// Deterministic PDA: seeds = [b"proposal", agent.key().as_ref(), &nonce.to_le_bytes()]
#[account]
#[derive(InitSpace)]
pub struct ActionProposal {
    pub agent: Pubkey,
    pub owner: Pubkey,
    pub nonce: u64,
    pub target_program: Pubkey,
    #[max_len(32)]
    pub instruction_type: String,
    pub lamports: u64,
    pub summary_hash: [u8; 32],
    pub status: ProposalStatus,
    pub created_at: i64,
    pub expires_at: i64,
    pub approved_at: i64,
    pub executed_at: i64,
    pub bump: u8,
}

/// Deterministic PDA: seeds = [b"execution", proposal.key().as_ref()]
#[account]
#[derive(InitSpace)]
pub struct ExecutionRecord {
    pub proposal: Pubkey,
    pub agent: Pubkey,
    pub executor: Pubkey,
    pub target_program: Pubkey,
    #[max_len(32)]
    pub instruction_type: String,
    pub lamports: u64,
    pub tx_reference_hash: [u8; 32],
    pub succeeded: bool,
    pub executed_at: i64,
    pub bump: u8,
}
