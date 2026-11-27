import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  Agent,
  PermissionPolicy,
  SOLANA_MEMO_PROGRAM_ID,
  SOLANA_SYSTEM_PROGRAM_ID,
  DEFAULT_SOLAGENT_PROGRAM_ID,
} from '@solagent/shared';
import { AgentOrchestrator } from '../orchestrator.js';
import { evaluatePermissions } from '../permissionEngine.js';

const OWNER_WALLET = '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin';

function makeFixture(): { agent: Agent; policy: PermissionPolicy } {
  const nowIso = new Date().toISOString();
  const agent: Agent = {
    id: 'agent-1',
    agentSlug: 'research-agent',
    name: 'ResearchAgent',
    purpose: 'Analyzes Solana Devnet tasks and records verifiable attestations.',
    behaviorPrompt: 'Always explain transaction risks clearly.',
    ownerWallet: OWNER_WALLET,
    agentPda: 'CR2Q7keSznRqumRwpzqJsoX1azm6Q23abCQANFodHjXk',
    status: 'active',
    nonce: 0,
    onChainRegistered: false,
    registrationTxSignature: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const policy: PermissionPolicy = {
    id: 'perm-1',
    agentId: 'agent-1',
    permissionPda: 'CR2Q7keSznRqumRwpzqJsoX1azm6Q23abCQANFodHjXk',
    allowedPrograms: [SOLANA_MEMO_PROGRAM_ID],
    allowedInstructions: ['memo:record'],
    maxLamportsPerTx: 50_000_000,
    maxDailyTxs: 5,
    dailyTxCount: 0,
    dailyWindowStart: nowIso,
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    requireUserApproval: true,
    onChainSynced: false,
    lastSyncSignature: null,
    updatedAt: nowIso,
  };

  return { agent, policy };
}

describe('AgentOrchestrator & PermissionEngine', () => {
  it('generates and approves a permitted memo attestation task', async () => {
    const { agent, policy } = makeFixture();
    const orchestrator = new AgentOrchestrator({ providerPreference: 'heuristic' });

    const result = await orchestrator.interpretAndValidateTask({
      agent,
      permissions: policy,
      taskPrompt: 'Verify Solana Devnet slot health and record a research attestation memo.',
      solagentProgramId: DEFAULT_SOLAGENT_PROGRAM_ID,
      executionMode: 'devnet_native',
    });

    assert.equal(result.plan.targetProgram, SOLANA_MEMO_PROGRAM_ID);
    assert.equal(result.plan.instructionType, 'memo:record');
    assert.equal(result.permissionChecks.allowed, true);
    assert.equal(result.permissionChecks.reasons.length, 0);
  });

  it('blocks unauthorized program transfer even if task explicitly requests it', async () => {
    const { agent, policy } = makeFixture();
    const orchestrator = new AgentOrchestrator({ providerPreference: 'heuristic' });

    const result = await orchestrator.interpretAndValidateTask({
      agent,
      permissions: policy,
      taskPrompt: `Send 0.01 SOL to ${OWNER_WALLET}`,
      solagentProgramId: DEFAULT_SOLAGENT_PROGRAM_ID,
      executionMode: 'devnet_native',
    });

    assert.equal(result.plan.targetProgram, SOLANA_SYSTEM_PROGRAM_ID);
    assert.equal(result.permissionChecks.allowed, false);
    assert.ok(result.permissionChecks.reasons.some((r) => r.includes('not permitted')));
  });

  it('blocks lamport limit exceedance, expired permissions, and exhausted daily quota', () => {
    const { agent, policy } = makeFixture();
    policy.allowedPrograms = [SOLANA_SYSTEM_PROGRAM_ID];
    policy.allowedInstructions = ['system:transfer'];
    policy.maxLamportsPerTx = 10_000_000; // 0.01 SOL
    policy.dailyTxCount = 5;
    policy.expiresAt = new Date(Date.now() - 60_000).toISOString();

    const check = evaluatePermissions(agent, policy, {
      targetProgram: SOLANA_SYSTEM_PROGRAM_ID,
      instructionType: 'system:transfer',
      lamports: 25_000_000,
      recipientAddress: OWNER_WALLET,
      memoText: null,
      explanation: 'Transfer 0.025 SOL',
      riskSummary: 'Value transfer',
      aiConfidence: 0.9,
      providerUsed: 'heuristic:deterministic-v1',
      outOfScopeDetected: false,
      parameters: {},
    });

    assert.equal(check.allowed, false);
    assert.equal(check.reasons.length, 3);
  });
});
