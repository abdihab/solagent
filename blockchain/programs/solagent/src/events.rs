use anchor_lang::prelude::*;

use crate::state::{AgentStatus, ProposalStatus};

#[event]
pub struct AgentRegistered {
    pub agent: Pubkey,
    pub owner: Pubkey,
    pub agent_id: String,
    pub name: String,
    pub timestamp: i64,
}

#[event]
pub struct AgentStatusUpdated {
    pub agent: Pubkey,
    pub owner: Pubkey,
    pub status: AgentStatus,
    pub timestamp: i64,
}

#[event]
pub struct PermissionsConfigured {
    pub agent: Pubkey,
    pub permission_policy: Pubkey,
    pub owner: Pubkey,
    pub allowed_programs_count: u8,
    pub allowed_instructions_count: u8,
    pub max_lamports_per_tx: u64,
    pub max_daily_txs: u16,
    pub expires_at: i64,
    pub timestamp: i64,
}

#[event]
pub struct ProposalCreated {
    pub proposal: Pubkey,
    pub agent: Pubkey,
    pub owner: Pubkey,
    pub nonce: u64,
    pub target_program: Pubkey,
    pub instruction_type: String,
    pub lamports: u64,
    pub summary_hash: [u8; 32],
    pub expires_at: i64,
    pub timestamp: i64,
}

#[event]
pub struct ProposalStatusChanged {
    pub proposal: Pubkey,
    pub agent: Pubkey,
    pub owner: Pubkey,
    pub status: ProposalStatus,
    pub timestamp: i64,
}

#[event]
pub struct ExecutionRecorded {
    pub execution: Pubkey,
    pub proposal: Pubkey,
    pub agent: Pubkey,
    pub executor: Pubkey,
    pub target_program: Pubkey,
    pub instruction_type: String,
    pub lamports: u64,
    pub tx_reference_hash: [u8; 32],
    pub succeeded: bool,
    pub timestamp: i64,
}
