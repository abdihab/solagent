import crypto from 'node:crypto';
import {
  ActionProposal,
  ActivityLogEntry,
  Agent,
  AgentStatus,
  DashboardMetrics,
  PermissionCheckResult,
  PermissionPolicy,
  ProposalStatus,
} from '@solagent/shared';
import { DatabaseClient } from './index.js';

function parseJsonField<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}

function toIsoString(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value ?? new Date().toISOString());
}

function toNullableIso(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function mapPolicyRow(row: Record<string, unknown>): PermissionPolicy {
  return {
    id: String(row.id),
    agentId: String(row.agent_id),
    permissionPda: String(row.permission_pda),
    allowedPrograms: parseJsonField<string[]>(row.allowed_programs_json, []),
    allowedInstructions: parseJsonField<string[]>(row.allowed_instructions_json, []),
    maxLamportsPerTx: Number(row.max_lamports_per_tx),
    maxDailyTxs: Number(row.max_daily_txs),
    dailyTxCount: Number(row.daily_tx_count),
    dailyWindowStart: toIsoString(row.daily_window_start),
    expiresAt: toNullableIso(row.expires_at),
    requireUserApproval: Boolean(row.require_user_approval),
    onChainSynced: Boolean(row.on_chain_synced),
    lastSyncSignature: row.last_sync_signature ? String(row.last_sync_signature) : null,
    updatedAt: toIsoString(row.updated_at),
  };
}

function mapAgentRow(row: Record<string, unknown>, permissions?: PermissionPolicy): Agent {
  return {
    id: String(row.id),
    agentSlug: String(row.agent_slug),
    name: String(row.name),
    purpose: String(row.purpose),
    behaviorPrompt: String(row.behavior_prompt),
    ownerWallet: String(row.owner_wallet),
    agentPda: String(row.agent_pda),
    status: String(row.status) as AgentStatus,
    nonce: Number(row.nonce),
    onChainRegistered: Boolean(row.on_chain_registered),
    registrationTxSignature: row.registration_tx_signature
      ? String(row.registration_tx_signature)
      : null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
    permissions,
  };
}

function mapProposalRow(row: Record<string, unknown>): ActionProposal {
  return {
    id: String(row.id),
    agentId: String(row.agent_id),
    ownerWallet: String(row.owner_wallet),
    nonce: Number(row.nonce),
    proposalPda: String(row.proposal_pda),
    executionPda: String(row.execution_pda),
    taskPrompt: String(row.task_prompt),
    targetProgram: String(row.target_program),
    instructionType: String(row.instruction_type),
    lamports: Number(row.lamports),
    recipientAddress: row.recipient_address ? String(row.recipient_address) : null,
    memoText: row.memo_text ? String(row.memo_text) : null,
    explanation: String(row.explanation),
    riskSummary: String(row.risk_summary),
    summaryHash: String(row.summary_hash),
    providerUsed: String(row.provider_used),
    executionMode: (row.execution_mode === 'anchor_registry'
      ? 'anchor_registry'
      : 'devnet_native') as 'devnet_native' | 'anchor_registry',
    parametersJson: parseJsonField<Record<string, unknown>>(row.parameters_json, {}),
    permissionChecks: parseJsonField<PermissionCheckResult>(row.permission_checks_json, {
      allowed: false,
      reasons: [],
      checks: [],
      remainingDailyTxs: 0,
    }),
    status: String(row.status) as ProposalStatus,
    unsignedTxBase64: row.unsigned_tx_base64 ? String(row.unsigned_tx_base64) : null,
    recentBlockhash: row.recent_blockhash ? String(row.recent_blockhash) : null,
    txSignature: row.tx_signature ? String(row.tx_signature) : null,
    explorerUrl: row.explorer_url ? String(row.explorer_url) : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    expiresAt: toIsoString(row.expires_at),
    createdAt: toIsoString(row.created_at),
    approvedAt: toNullableIso(row.approved_at),
    executedAt: toNullableIso(row.executed_at),
  };
}

export class SolagentRepository {
  constructor(private readonly db: DatabaseClient) {}

  async listAgents(ownerWallet?: string): Promise<Agent[]> {
    const agentRows = ownerWallet
      ? await this.db.query(
          'SELECT * FROM agents WHERE owner_wallet = $1 ORDER BY created_at DESC',
          [ownerWallet]
        )
      : await this.db.query('SELECT * FROM agents ORDER BY created_at DESC');

    if (agentRows.length === 0) return [];

    const policyRows = await this.db.query('SELECT * FROM permission_policies');
    const policyMap = new Map<string, PermissionPolicy>();
    for (const pRow of policyRows) {
      const policy = mapPolicyRow(pRow);
      policyMap.set(policy.agentId, policy);
    }

    return agentRows.map((row) => mapAgentRow(row, policyMap.get(String(row.id))));
  }

  async getAgentById(id: string): Promise<Agent | null> {
    const row = await this.db.queryOne('SELECT * FROM agents WHERE id = $1', [id]);
    if (!row) return null;
    const policyRow = await this.db.queryOne('SELECT * FROM permission_policies WHERE agent_id = $1', [
      id,
    ]);
    return mapAgentRow(row, policyRow ? mapPolicyRow(policyRow) : undefined);
  }

  async createAgent(input: {
    id: string;
    agentSlug: string;
    name: string;
    purpose: string;
    behaviorPrompt: string;
    ownerWallet: string;
    agentPda: string;
    permissionId: string;
    permissionPda: string;
    allowedPrograms: string[];
    allowedInstructions: string[];
    maxLamportsPerTx: number;
    maxDailyTxs: number;
    expiresAt: string | null;
  }): Promise<Agent> {
    const now = new Date().toISOString();
    await this.db.execute(
      `INSERT INTO agents (
        id, agent_slug, name, purpose, behavior_prompt, owner_wallet, agent_pda,
        status, nonce, on_chain_registered, registration_tx_signature, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', 0, $8, NULL, $9, $10)`,
      [
        input.id,
        input.agentSlug,
        input.name,
        input.purpose,
        input.behaviorPrompt,
        input.ownerWallet,
        input.agentPda,
        false,
        now,
        now,
      ]
    );

    await this.db.execute(
      `INSERT INTO permission_policies (
        id, agent_id, permission_pda, allowed_programs_json, allowed_instructions_json,
        max_lamports_per_tx, max_daily_txs, daily_tx_count, daily_window_start,
        expires_at, require_user_approval, on_chain_synced, last_sync_signature, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 0, $8, $9, $10, $11, NULL, $12)`,
      [
        input.permissionId,
        input.id,
        input.permissionPda,
        JSON.stringify(input.allowedPrograms),
        JSON.stringify(input.allowedInstructions),
        input.maxLamportsPerTx,
        input.maxDailyTxs,
        now,
        input.expiresAt,
        true,
        false,
        now,
      ]
    );

    await this.logActivity({
      agentId: input.id,
      proposalId: null,
      eventType: 'agent_created',
      summary: `Created AI agent "${input.name}" with deterministic PDA ${input.agentPda}.`,
      txSignature: null,
      explorerUrl: null,
      metadata: { ownerWallet: input.ownerWallet, agentPda: input.agentPda },
    });

    const created = await this.getAgentById(input.id);
    if (!created) throw new Error('Failed to retrieve created agent');
    return created;
  }

  async updateAgent(
    id: string,
    patch: { name?: string; purpose?: string; behaviorPrompt?: string; status?: AgentStatus }
  ): Promise<Agent | null> {
    const existing = await this.getAgentById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const nextName = patch.name ?? existing.name;
    const nextPurpose = patch.purpose ?? existing.purpose;
    const nextPrompt = patch.behaviorPrompt ?? existing.behaviorPrompt;
    const nextStatus = patch.status ?? existing.status;

    await this.db.execute(
      `UPDATE agents SET name = $1, purpose = $2, behavior_prompt = $3, status = $4, updated_at = $5 WHERE id = $6`,
      [nextName, nextPurpose, nextPrompt, nextStatus, now, id]
    );

    if (patch.status && patch.status !== existing.status) {
      await this.logActivity({
        agentId: id,
        proposalId: null,
        eventType: 'agent_status_changed',
        summary: `Agent "${nextName}" status changed from ${existing.status} to ${nextStatus}.`,
        txSignature: null,
        explorerUrl: null,
        metadata: { previousStatus: existing.status, newStatus: nextStatus },
      });
    }

    return this.getAgentById(id);
  }

  async markAgentOnChainRegistered(id: string, txSignature: string, explorerUrl: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE agents SET on_chain_registered = $1, registration_tx_signature = $2, updated_at = $3 WHERE id = $4`,
      [true, txSignature, now, id]
    );
    await this.logActivity({
      agentId: id,
      proposalId: null,
      eventType: 'transaction_confirmed',
      summary: `Registered AgentAccount PDA on Solana Devnet.`,
      txSignature,
      explorerUrl,
      metadata: { instruction: 'solagent:register_agent' },
    });
  }

  async deleteAgent(id: string): Promise<boolean> {
    const existing = await this.getAgentById(id);
    if (!existing) return false;
    await this.db.execute('DELETE FROM agents WHERE id = $1', [id]);
    return true;
  }

  async updatePermissions(
    agentId: string,
    policyUpdate: {
      allowedPrograms: string[];
      allowedInstructions: string[];
      maxLamportsPerTx: number;
      maxDailyTxs: number;
      expiresAt: string | null;
      requireUserApproval: true;
    }
  ): Promise<PermissionPolicy | null> {
    const existing = await this.getAgentById(agentId);
    if (!existing) return null;

    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE permission_policies SET
        allowed_programs_json = $1,
        allowed_instructions_json = $2,
        max_lamports_per_tx = $3,
        max_daily_txs = $4,
        expires_at = $5,
        require_user_approval = $6,
        on_chain_synced = $7,
        updated_at = $8
      WHERE agent_id = $9`,
      [
        JSON.stringify(policyUpdate.allowedPrograms),
        JSON.stringify(policyUpdate.allowedInstructions),
        policyUpdate.maxLamportsPerTx,
        policyUpdate.maxDailyTxs,
        policyUpdate.expiresAt,
        true,
        false,
        now,
        agentId,
      ]
    );

    await this.logActivity({
      agentId,
      proposalId: null,
      eventType: 'permissions_updated',
      summary: `Updated permission policy (${policyUpdate.allowedPrograms.length} programs, max ${policyUpdate.maxDailyTxs} tx/day).`,
      txSignature: null,
      explorerUrl: null,
      metadata: policyUpdate,
    });

    const updated = await this.getAgentById(agentId);
    return updated?.permissions ?? null;
  }

  async markPermissionsOnChainSynced(
    agentId: string,
    txSignature: string,
    explorerUrl: string
  ): Promise<void> {
    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE permission_policies SET on_chain_synced = $1, last_sync_signature = $2, updated_at = $3 WHERE agent_id = $4`,
      [true, txSignature, now, agentId]
    );
    await this.logActivity({
      agentId,
      proposalId: null,
      eventType: 'transaction_confirmed',
      summary: `Synced PermissionPolicy PDA on Solana Devnet.`,
      txSignature,
      explorerUrl,
      metadata: { instruction: 'solagent:configure_permissions' },
    });
  }

  async createProposal(input: {
    id: string;
    agentId: string;
    ownerWallet: string;
    nonce: number;
    proposalPda: string;
    executionPda: string;
    taskPrompt: string;
    targetProgram: string;
    instructionType: string;
    lamports: number;
    recipientAddress: string | null;
    memoText: string | null;
    explanation: string;
    riskSummary: string;
    summaryHash: string;
    providerUsed: string;
    executionMode: 'devnet_native' | 'anchor_registry';
    parametersJson: Record<string, unknown>;
    permissionChecks: PermissionCheckResult;
    status: ProposalStatus;
    unsignedTxBase64: string | null;
    recentBlockhash: string | null;
    expiresAt: string;
  }): Promise<ActionProposal> {
    const now = new Date().toISOString();
    await this.db.execute(
      `INSERT INTO action_proposals (
        id, agent_id, owner_wallet, nonce, proposal_pda, execution_pda, task_prompt,
        target_program, instruction_type, lamports, recipient_address, memo_text,
        explanation, risk_summary, summary_hash, provider_used, execution_mode,
        parameters_json, permission_checks_json, status, unsigned_tx_base64,
        recent_blockhash, expires_at, created_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11, $12,
        $13, $14, $15, $16, $17,
        $18, $19, $20, $21,
        $22, $23, $24
      )`,
      [
        input.id,
        input.agentId,
        input.ownerWallet,
        input.nonce,
        input.proposalPda,
        input.executionPda,
        input.taskPrompt,
        input.targetProgram,
        input.instructionType,
        input.lamports,
        input.recipientAddress,
        input.memoText,
        input.explanation,
        input.riskSummary,
        input.summaryHash,
        input.providerUsed,
        input.executionMode,
        JSON.stringify(input.parametersJson),
        JSON.stringify(input.permissionChecks),
        input.status,
        input.unsignedTxBase64,
        input.recentBlockhash,
        input.expiresAt,
        now,
      ]
    );

    // Increment agent sequential nonce for every proposal created to preserve PDA uniqueness.
    await this.db.execute(`UPDATE agents SET nonce = nonce + 1, updated_at = $1 WHERE id = $2`, [
      now,
      input.agentId,
    ]);

    await this.logActivity({
      agentId: input.agentId,
      proposalId: input.id,
      eventType: input.status === 'blocked' ? 'proposal_blocked' : 'proposal_generated',
      summary:
        input.status === 'blocked'
          ? `Blocked out-of-policy proposal (${input.instructionType}): ${input.permissionChecks.reasons.join('; ')}`
          : `Prepared action proposal (${input.instructionType}) awaiting wallet approval.`,
      txSignature: null,
      explorerUrl: null,
      metadata: {
        targetProgram: input.targetProgram,
        instructionType: input.instructionType,
        lamports: input.lamports,
        allowed: input.permissionChecks.allowed,
      },
    });

    const created = await this.getProposalById(input.id);
    if (!created) throw new Error('Failed to fetch created proposal');
    return created;
  }

  async listProposals(filter: { agentId?: string; status?: string } = {}): Promise<ActionProposal[]> {
    // Auto-expire overdue pending/approved proposals cleanly before listing
    await this.expireOverdueProposals();

    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filter.agentId) {
      params.push(filter.agentId);
      conditions.push(`agent_id = $${params.length}`);
    }
    if (filter.status) {
      params.push(filter.status);
      conditions.push(`status = $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await this.db.query(
      `SELECT * FROM action_proposals ${where} ORDER BY created_at DESC`,
      params
    );
    return rows.map(mapProposalRow);
  }

  async getProposalById(id: string): Promise<ActionProposal | null> {
    await this.expireOverdueProposals();
    const row = await this.db.queryOne('SELECT * FROM action_proposals WHERE id = $1', [id]);
    return row ? mapProposalRow(row) : null;
  }

  async findProposalBySignature(txSignature: string): Promise<ActionProposal | null> {
    const row = await this.db.queryOne('SELECT * FROM action_proposals WHERE tx_signature = $1', [
      txSignature,
    ]);
    return row ? mapProposalRow(row) : null;
  }

  async markProposalApproved(
    id: string,
    unsignedTxBase64: string,
    recentBlockhash: string
  ): Promise<ActionProposal | null> {
    const existing = await this.getProposalById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE action_proposals SET
        status = 'approved',
        unsigned_tx_base64 = $1,
        recent_blockhash = $2,
        approved_at = $3
      WHERE id = $4`,
      [unsignedTxBase64, recentBlockhash, now, id]
    );

    await this.logActivity({
      agentId: existing.agentId,
      proposalId: id,
      eventType: 'proposal_approved',
      summary: `Owner approved proposal (${existing.instructionType}) for wallet signing.`,
      txSignature: null,
      explorerUrl: null,
      metadata: { recentBlockhash },
    });

    return this.getProposalById(id);
  }

  async markProposalRejected(id: string, reason?: string): Promise<ActionProposal | null> {
    const existing = await this.getProposalById(id);
    if (!existing) return null;

    await this.db.execute(
      `UPDATE action_proposals SET status = 'rejected', rejection_reason = $1 WHERE id = $2`,
      [reason || 'Rejected by owner in Transaction Approval Center.', id]
    );

    await this.logActivity({
      agentId: existing.agentId,
      proposalId: id,
      eventType: 'proposal_rejected',
      summary: `Rejected proposal (${existing.instructionType})${reason ? `: ${reason}` : '.'}`,
      txSignature: null,
      explorerUrl: null,
      metadata: { reason: reason || null },
    });

    return this.getProposalById(id);
  }

  async markProposalExecuted(
    id: string,
    txSignature: string,
    explorerUrl: string,
    slot: number
  ): Promise<ActionProposal | null> {
    const existing = await this.getProposalById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE action_proposals SET
        status = 'executed',
        tx_signature = $1,
        explorer_url = $2,
        executed_at = $3
      WHERE id = $4`,
      [txSignature, explorerUrl, now, id]
    );

    // Update daily transaction quota counter (with 24h rollover)
    const agent = await this.getAgentById(existing.agentId);
    if (agent?.permissions) {
      const windowStart = new Date(agent.permissions.dailyWindowStart).getTime();
      const expiredWindow = Date.now() - windowStart >= 86_400_000;
      const nextCount = expiredWindow ? 1 : agent.permissions.dailyTxCount + 1;
      const nextWindowStart = expiredWindow ? now : agent.permissions.dailyWindowStart;

      await this.db.execute(
        `UPDATE permission_policies SET daily_tx_count = $1, daily_window_start = $2, updated_at = $3 WHERE agent_id = $4`,
        [nextCount, nextWindowStart, now, existing.agentId]
      );
    }

    await this.logActivity({
      agentId: existing.agentId,
      proposalId: id,
      eventType: 'transaction_confirmed',
      summary: `Confirmed ${existing.instructionType} on Solana Devnet (slot ${slot}).`,
      txSignature,
      explorerUrl,
      metadata: { slot, targetProgram: existing.targetProgram, lamports: existing.lamports },
    });

    return this.getProposalById(id);
  }

  async expireOverdueProposals(): Promise<void> {
    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE action_proposals SET status = 'expired'
       WHERE status IN ('pending', 'approved') AND expires_at < $1`,
      [now]
    );
  }

  async logActivity(input: {
    agentId: string;
    proposalId: string | null;
    eventType: ActivityLogEntry['eventType'];
    summary: string;
    txSignature: string | null;
    explorerUrl: string | null;
    metadata: Record<string, unknown>;
  }): Promise<void> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await this.db.execute(
      `INSERT INTO activity_logs (
        id, agent_id, proposal_id, event_type, summary, tx_signature, explorer_url, metadata_json, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        id,
        input.agentId,
        input.proposalId,
        input.eventType,
        input.summary,
        input.txSignature,
        input.explorerUrl,
        JSON.stringify(input.metadata),
        now,
      ]
    );
  }

  async listActivity(limit = 50): Promise<ActivityLogEntry[]> {
    const rows = await this.db.query(
      `SELECT l.*, a.name AS agent_name
       FROM activity_logs l
       LEFT JOIN agents a ON a.id = l.agent_id
       ORDER BY l.created_at DESC
       LIMIT $1`,
      [limit]
    );
    return rows.map((row) => ({
      id: String(row.id),
      agentId: String(row.agent_id),
      agentName: row.agent_name ? String(row.agent_name) : undefined,
      proposalId: row.proposal_id ? String(row.proposal_id) : null,
      eventType: String(row.event_type) as ActivityLogEntry['eventType'],
      summary: String(row.summary),
      txSignature: row.tx_signature ? String(row.tx_signature) : null,
      explorerUrl: row.explorer_url ? String(row.explorer_url) : null,
      metadata: parseJsonField<Record<string, unknown>>(row.metadata_json, {}),
      createdAt: toIsoString(row.created_at),
    }));
  }

  async getMetrics(): Promise<DashboardMetrics> {
    await this.expireOverdueProposals();
    const agents = await this.db.query('SELECT status FROM agents');
    const proposals = await this.db.query('SELECT status, tx_signature FROM action_proposals');

    let activeAgents = 0;
    for (const a of agents) {
      if (a.status === 'active') activeAgents++;
    }

    let pendingApprovals = 0;
    let completedActions = 0;
    let rejectedActions = 0;
    let blockedActions = 0;
    let confirmedOnChainCount = 0;

    for (const p of proposals) {
      if (p.status === 'pending' || p.status === 'approved') pendingApprovals++;
      if (p.status === 'executed') completedActions++;
      if (p.status === 'rejected') rejectedActions++;
      if (p.status === 'blocked') blockedActions++;
      if (p.tx_signature) confirmedOnChainCount++;
    }

    return {
      totalAgents: agents.length,
      activeAgents,
      pendingApprovals,
      completedActions,
      rejectedActions,
      blockedActions,
      confirmedOnChainCount,
    };
  }
}
