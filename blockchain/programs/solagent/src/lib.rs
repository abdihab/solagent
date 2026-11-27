use anchor_lang::prelude::*;

pub mod errors;
pub mod events;
pub mod state;

use errors::SolagentError;
use events::*;
use state::*;

declare_id!("CR2Q7keSznRqumRwpzqJsoX1azm6Q23abCQANFodHjXk");

#[program]
pub mod solagent {
    use super::*;

    /// Registers a new AI agent PDA owned by the signing wallet.
    pub fn register_agent(
        ctx: Context<RegisterAgent>,
        agent_id: String,
        name: String,
        purpose: String,
    ) -> Result<()> {
        require!(
            (2..=MAX_AGENT_ID_LEN).contains(&agent_id.len()) && agent_id.is_ascii(),
            SolagentError::InvalidAgentId
        );
        require!(
            (2..=MAX_AGENT_NAME_LEN).contains(&name.len()),
            SolagentError::InvalidAgentName
        );
        require!(
            (5..=MAX_AGENT_PURPOSE_LEN).contains(&purpose.len()),
            SolagentError::InvalidAgentPurpose
        );

        let now = Clock::get()?.unix_timestamp;
        let agent = &mut ctx.accounts.agent;
        agent.owner = ctx.accounts.owner.key();
        agent.agent_id = agent_id.clone();
        agent.name = name.clone();
        agent.purpose = purpose;
        agent.status = AgentStatus::Active;
        agent.nonce = 0;
        agent.total_proposals = 0;
        agent.total_executed = 0;
        agent.total_rejected = 0;
        agent.created_at = now;
        agent.updated_at = now;
        agent.bump = ctx.bumps.agent;

        emit!(AgentRegistered {
            agent: agent.key(),
            owner: agent.owner,
            agent_id,
            name,
            timestamp: now,
        });

        Ok(())
    }

    /// Updates an existing agent's lifecycle status (Active, Paused, or Revoked).
    pub fn update_agent_status(
        ctx: Context<UpdateAgentStatus>,
        status: AgentStatus,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let agent = &mut ctx.accounts.agent;
        agent.status = status;
        agent.updated_at = now;

        emit!(AgentStatusUpdated {
            agent: agent.key(),
            owner: agent.owner,
            status,
            timestamp: now,
        });

        Ok(())
    }

    /// Creates or updates the deterministic PermissionPolicy PDA for an agent.
    pub fn configure_permissions(
        ctx: Context<ConfigurePermissions>,
        allowed_programs: Vec<Pubkey>,
        allowed_instructions: Vec<String>,
        max_lamports_per_tx: u64,
        max_daily_txs: u16,
        expires_at: i64,
        require_user_approval: bool,
    ) -> Result<()> {
        require!(
            !allowed_programs.is_empty() && !allowed_instructions.is_empty(),
            SolagentError::EmptyPermissionAllowlist
        );
        require!(
            allowed_programs.len() <= MAX_ALLOWED_PROGRAMS,
            SolagentError::TooManyAllowedPrograms
        );
        require!(
            allowed_instructions.len() <= MAX_ALLOWED_INSTRUCTIONS,
            SolagentError::TooManyAllowedInstructions
        );
        for ix_type in &allowed_instructions {
            require!(
                !ix_type.is_empty() && ix_type.len() <= MAX_INSTRUCTION_TYPE_LEN,
                SolagentError::InvalidInstructionType
            );
        }
        require!(max_daily_txs > 0, SolagentError::InvalidDailyLimit);
        require!(require_user_approval, SolagentError::UserApprovalRequired);

        let now = Clock::get()?.unix_timestamp;
        if expires_at > 0 {
            require!(expires_at > now, SolagentError::InvalidExpiration);
        }

        let policy = &mut ctx.accounts.permission_policy;
        let is_new = policy.agent == Pubkey::default();

        policy.agent = ctx.accounts.agent.key();
        policy.owner = ctx.accounts.owner.key();
        policy.allowed_programs = allowed_programs.clone();
        policy.allowed_instructions = allowed_instructions.clone();
        policy.max_lamports_per_tx = max_lamports_per_tx;
        policy.max_daily_txs = max_daily_txs;
        if is_new {
            policy.daily_tx_count = 0;
            policy.daily_window_start = now;
        }
        policy.expires_at = expires_at;
        policy.require_user_approval = require_user_approval;
        policy.updated_at = now;
        policy.bump = ctx.bumps.permission_policy;

        emit!(PermissionsConfigured {
            agent: policy.agent,
            permission_policy: policy.key(),
            owner: policy.owner,
            allowed_programs_count: allowed_programs.len() as u8,
            allowed_instructions_count: allowed_instructions.len() as u8,
            max_lamports_per_tx,
            max_daily_txs,
            expires_at,
            timestamp: now,
        });

        Ok(())
    }

    /// Anchors an AI-proposed blockchain action on-chain after validating against PermissionPolicy.
    pub fn create_proposal(
        ctx: Context<CreateProposal>,
        nonce: u64,
        target_program: Pubkey,
        instruction_type: String,
        lamports: u64,
        summary_hash: [u8; 32],
        expires_at: i64,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let agent = &mut ctx.accounts.agent;
        let policy = &mut ctx.accounts.permission_policy;

        require!(agent.status == AgentStatus::Active, SolagentError::AgentInactive);
        require!(nonce == agent.nonce, SolagentError::InvalidNonce);
        require!(
            !instruction_type.is_empty() && instruction_type.len() <= MAX_INSTRUCTION_TYPE_LEN,
            SolagentError::InvalidInstructionType
        );
        require!(expires_at > now, SolagentError::InvalidExpiration);

        validate_policy_for_action(
            policy,
            &target_program,
            &instruction_type,
            lamports,
            now,
            false,
        )?;

        let proposal = &mut ctx.accounts.proposal;
        proposal.agent = agent.key();
        proposal.owner = ctx.accounts.owner.key();
        proposal.nonce = nonce;
        proposal.target_program = target_program;
        proposal.instruction_type = instruction_type.clone();
        proposal.lamports = lamports;
        proposal.summary_hash = summary_hash;
        proposal.status = ProposalStatus::Pending;
        proposal.created_at = now;
        proposal.expires_at = expires_at;
        proposal.approved_at = 0;
        proposal.executed_at = 0;
        proposal.bump = ctx.bumps.proposal;

        agent.nonce = agent.nonce.checked_add(1).ok_or(SolagentError::MathOverflow)?;
        agent.total_proposals = agent
            .total_proposals
            .checked_add(1)
            .ok_or(SolagentError::MathOverflow)?;
        agent.updated_at = now;

        emit!(ProposalCreated {
            proposal: proposal.key(),
            agent: agent.key(),
            owner: proposal.owner,
            nonce,
            target_program,
            instruction_type,
            lamports,
            summary_hash,
            expires_at,
            timestamp: now,
        });

        Ok(())
    }

    /// Owner signs to approve a pending proposal after re-validating live permissions and expiration.
    pub fn approve_proposal(ctx: Context<ReviewProposal>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let agent = &ctx.accounts.agent;
        let policy = &mut ctx.accounts.permission_policy;
        let proposal = &mut ctx.accounts.proposal;

        require!(agent.status == AgentStatus::Active, SolagentError::AgentInactive);
        require!(
            proposal.status == ProposalStatus::Pending,
            SolagentError::ProposalNotPending
        );
        require!(now <= proposal.expires_at, SolagentError::ProposalExpired);

        validate_policy_for_action(
            policy,
            &proposal.target_program,
            &proposal.instruction_type,
            proposal.lamports,
            now,
            false,
        )?;

        proposal.status = ProposalStatus::Approved;
        proposal.approved_at = now;

        emit!(ProposalStatusChanged {
            proposal: proposal.key(),
            agent: agent.key(),
            owner: proposal.owner,
            status: ProposalStatus::Approved,
            timestamp: now,
        });

        Ok(())
    }

    /// Owner rejects a pending proposal.
    pub fn reject_proposal(ctx: Context<ReviewProposal>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let agent = &mut ctx.accounts.agent;
        let proposal = &mut ctx.accounts.proposal;

        require!(
            proposal.status == ProposalStatus::Pending,
            SolagentError::ProposalNotPending
        );

        proposal.status = ProposalStatus::Rejected;
        agent.total_rejected = agent
            .total_rejected
            .checked_add(1)
            .ok_or(SolagentError::MathOverflow)?;
        agent.updated_at = now;

        emit!(ProposalStatusChanged {
            proposal: proposal.key(),
            agent: agent.key(),
            owner: proposal.owner,
            status: ProposalStatus::Rejected,
            timestamp: now,
        });

        Ok(())
    }

    /// Records verified execution of an owner-approved proposal and consumes daily quota.
    pub fn record_execution(
        ctx: Context<RecordExecution>,
        tx_reference_hash: [u8; 32],
        succeeded: bool,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let agent = &mut ctx.accounts.agent;
        let policy = &mut ctx.accounts.permission_policy;
        let proposal = &mut ctx.accounts.proposal;

        require!(agent.status == AgentStatus::Active, SolagentError::AgentInactive);
        require!(
            proposal.status == ProposalStatus::Approved,
            SolagentError::ProposalNotApproved
        );
        require!(now <= proposal.expires_at, SolagentError::ProposalExpired);

        validate_policy_for_action(
            policy,
            &proposal.target_program,
            &proposal.instruction_type,
            proposal.lamports,
            now,
            true,
        )?;

        proposal.status = ProposalStatus::Executed;
        proposal.executed_at = now;

        agent.total_executed = agent
            .total_executed
            .checked_add(1)
            .ok_or(SolagentError::MathOverflow)?;
        agent.updated_at = now;

        let execution = &mut ctx.accounts.execution;
        execution.proposal = proposal.key();
        execution.agent = agent.key();
        execution.executor = ctx.accounts.owner.key();
        execution.target_program = proposal.target_program;
        execution.instruction_type = proposal.instruction_type.clone();
        execution.lamports = proposal.lamports;
        execution.tx_reference_hash = tx_reference_hash;
        execution.succeeded = succeeded;
        execution.executed_at = now;
        execution.bump = ctx.bumps.execution;

        emit!(ExecutionRecorded {
            execution: execution.key(),
            proposal: proposal.key(),
            agent: agent.key(),
            executor: execution.executor,
            target_program: execution.target_program,
            instruction_type: execution.instruction_type.clone(),
            lamports: execution.lamports,
            tx_reference_hash,
            succeeded,
            timestamp: now,
        });

        Ok(())
    }
}

/// Shared on-chain permission policy validator enforcing allowlists, limits, expiry, and daily quota.
fn validate_policy_for_action(
    policy: &mut PermissionPolicy,
    target_program: &Pubkey,
    instruction_type: &str,
    lamports: u64,
    now: i64,
    consume_quota: bool,
) -> Result<()> {
    require!(policy.require_user_approval, SolagentError::UserApprovalRequired);

    if policy.expires_at > 0 {
        require!(now <= policy.expires_at, SolagentError::PermissionsExpired);
    }

    require!(
        policy.allowed_programs.contains(target_program),
        SolagentError::ProgramNotPermitted
    );
    require!(
        policy
            .allowed_instructions
            .iter()
            .any(|allowed| allowed == instruction_type),
        SolagentError::InstructionNotPermitted
    );
    require!(
        lamports <= policy.max_lamports_per_tx,
        SolagentError::LamportLimitExceeded
    );

    if now.saturating_sub(policy.daily_window_start) >= SECONDS_PER_DAY {
        policy.daily_tx_count = 0;
        policy.daily_window_start = now;
    }

    require!(
        policy.daily_tx_count < policy.max_daily_txs,
        SolagentError::DailyQuotaExceeded
    );

    if consume_quota {
        policy.daily_tx_count = policy
            .daily_tx_count
            .checked_add(1)
            .ok_or(SolagentError::MathOverflow)?;
    }

    Ok(())
}

#[derive(Accounts)]
#[instruction(agent_id: String)]
pub struct RegisterAgent<'info> {
    #[account(
        init,
        payer = owner,
        space = 8 + AgentAccount::INIT_SPACE,
        seeds = [b"agent", owner.key().as_ref(), agent_id.as_bytes()],
        bump
    )]
    pub agent: Account<'info, AgentAccount>,
    #[account(mut)]
    pub owner: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateAgentStatus<'info> {
    #[account(
        mut,
        has_one = owner @ SolagentError::UnauthorizedOwner,
        seeds = [b"agent", owner.key().as_ref(), agent.agent_id.as_bytes()],
        bump = agent.bump
    )]
    pub agent: Account<'info, AgentAccount>,
    pub owner: Signer<'info>,
}

#[derive(Accounts)]
pub struct ConfigurePermissions<'info> {
    #[account(
        has_one = owner @ SolagentError::UnauthorizedOwner,
        seeds = [b"agent", owner.key().as_ref(), agent.agent_id.as_bytes()],
        bump = agent.bump
    )]
    pub agent: Account<'info, AgentAccount>,
    #[account(
        init_if_needed,
        payer = owner,
        space = 8 + PermissionPolicy::INIT_SPACE,
        seeds = [b"permission", agent.key().as_ref()],
        bump
    )]
    pub permission_policy: Account<'info, PermissionPolicy>,
    #[account(mut)]
    pub owner: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(nonce: u64)]
pub struct CreateProposal<'info> {
    #[account(
        mut,
        has_one = owner @ SolagentError::UnauthorizedOwner,
        seeds = [b"agent", owner.key().as_ref(), agent.agent_id.as_bytes()],
        bump = agent.bump
    )]
    pub agent: Account<'info, AgentAccount>,
    #[account(
        mut,
        has_one = owner @ SolagentError::UnauthorizedOwner,
        has_one = agent,
        seeds = [b"permission", agent.key().as_ref()],
        bump = permission_policy.bump
    )]
    pub permission_policy: Account<'info, PermissionPolicy>,
    #[account(
        init,
        payer = owner,
        space = 8 + ActionProposal::INIT_SPACE,
        seeds = [b"proposal", agent.key().as_ref(), &nonce.to_le_bytes()],
        bump
    )]
    pub proposal: Account<'info, ActionProposal>,
    #[account(mut)]
    pub owner: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ReviewProposal<'info> {
    #[account(
        mut,
        has_one = owner @ SolagentError::UnauthorizedOwner,
        seeds = [b"agent", owner.key().as_ref(), agent.agent_id.as_bytes()],
        bump = agent.bump
    )]
    pub agent: Account<'info, AgentAccount>,
    #[account(
        mut,
        has_one = owner @ SolagentError::UnauthorizedOwner,
        has_one = agent,
        seeds = [b"permission", agent.key().as_ref()],
        bump = permission_policy.bump
    )]
    pub permission_policy: Account<'info, PermissionPolicy>,
    #[account(
        mut,
        has_one = owner @ SolagentError::UnauthorizedOwner,
        has_one = agent,
        seeds = [b"proposal", agent.key().as_ref(), &proposal.nonce.to_le_bytes()],
        bump = proposal.bump
    )]
    pub proposal: Account<'info, ActionProposal>,
    pub owner: Signer<'info>,
}

#[derive(Accounts)]
pub struct RecordExecution<'info> {
    #[account(
        mut,
        has_one = owner @ SolagentError::UnauthorizedOwner,
        seeds = [b"agent", owner.key().as_ref(), agent.agent_id.as_bytes()],
        bump = agent.bump
    )]
    pub agent: Account<'info, AgentAccount>,
    #[account(
        mut,
        has_one = owner @ SolagentError::UnauthorizedOwner,
        has_one = agent,
        seeds = [b"permission", agent.key().as_ref()],
        bump = permission_policy.bump
    )]
    pub permission_policy: Account<'info, PermissionPolicy>,
    #[account(
        mut,
        has_one = owner @ SolagentError::UnauthorizedOwner,
        has_one = agent,
        seeds = [b"proposal", agent.key().as_ref(), &proposal.nonce.to_le_bytes()],
        bump = proposal.bump
    )]
    pub proposal: Account<'info, ActionProposal>,
    #[account(
        init,
        payer = owner,
        space = 8 + ExecutionRecord::INIT_SPACE,
        seeds = [b"execution", proposal.key().as_ref()],
        bump
    )]
    pub execution: Account<'info, ExecutionRecord>,
    #[account(mut)]
    pub owner: Signer<'info>,
    pub system_program: Program<'info, System>,
}
