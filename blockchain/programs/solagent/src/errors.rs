use anchor_lang::prelude::*;

#[error_code]
pub enum SolagentError {
    #[msg("Agent ID must be between 2 and 32 ASCII characters.")]
    InvalidAgentId,
    #[msg("Agent name must be between 2 and 64 characters.")]
    InvalidAgentName,
    #[msg("Agent purpose must be between 5 and 256 characters.")]
    InvalidAgentPurpose,
    #[msg("Instruction type identifier exceeds 32 characters or is empty.")]
    InvalidInstructionType,
    #[msg("Too many allowed programs specified (maximum 8).")]
    TooManyAllowedPrograms,
    #[msg("Too many allowed instructions specified (maximum 16).")]
    TooManyAllowedInstructions,
    #[msg("At least one allowed program and instruction must be configured.")]
    EmptyPermissionAllowlist,
    #[msg("User approval requirement cannot be disabled in SOLAGENT.")]
    UserApprovalRequired,
    #[msg("Agent is not currently active.")]
    AgentInactive,
    #[msg("Signer is not the authorized owner of this agent.")]
    UnauthorizedOwner,
    #[msg("Sequential proposal nonce mismatch (replay protection).")]
    InvalidNonce,
    #[msg("Target Solana program is not permitted by this agent's PermissionPolicy.")]
    ProgramNotPermitted,
    #[msg("Instruction type is not permitted by this agent's PermissionPolicy.")]
    InstructionNotPermitted,
    #[msg("Proposed lamport amount exceeds max_lamports_per_tx.")]
    LamportLimitExceeded,
    #[msg("Agent has reached its maximum daily transaction quota.")]
    DailyQuotaExceeded,
    #[msg("Agent permission policy has expired.")]
    PermissionsExpired,
    #[msg("Proposal expiration timestamp must be in the future.")]
    InvalidExpiration,
    #[msg("Proposal has expired and can no longer be approved or executed.")]
    ProposalExpired,
    #[msg("Proposal is not in Pending state.")]
    ProposalNotPending,
    #[msg("Proposal must be explicitly approved by the owner before execution.")]
    ProposalNotApproved,
    #[msg("Maximum daily transaction limit must be greater than zero.")]
    InvalidDailyLimit,
    #[msg("Arithmetic overflow encountered.")]
    MathOverflow,
}
