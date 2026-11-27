import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Keypair, SystemProgram } from '@solana/web3.js';
import {
  DEFAULT_SOLAGENT_PROGRAM_ID,
  SOLANA_MEMO_PROGRAM_ID,
  deriveAgentPda,
  deriveExecutionPda,
  derivePermissionPda,
  deriveProposalPda,
} from '@solagent/shared';
import {
  buildApproveProposalIx,
  buildConfigurePermissionsIx,
  buildCreateProposalIx,
  buildRecordExecutionIx,
  buildRegisterAgentIx,
} from '../solana/anchorCodec.js';

describe('Solana PDAs & Anchor Codec', () => {
  const owner = Keypair.generate().publicKey;
  const slug = 'research-agent-abc123';

  it('derives deterministic PDAs consistently', () => {
    const [agent1, bump1] = deriveAgentPda(owner.toBase58(), slug, DEFAULT_SOLAGENT_PROGRAM_ID);
    const [agent2, bump2] = deriveAgentPda(owner.toBase58(), slug, DEFAULT_SOLAGENT_PROGRAM_ID);
    assert.equal(agent1.toBase58(), agent2.toBase58());
    assert.equal(bump1, bump2);

    const [perm] = derivePermissionPda(agent1, DEFAULT_SOLAGENT_PROGRAM_ID);
    const [prop0] = deriveProposalPda(agent1, 0, DEFAULT_SOLAGENT_PROGRAM_ID);
    const [prop1] = deriveProposalPda(agent1, 1, DEFAULT_SOLAGENT_PROGRAM_ID);
    const [exec0] = deriveExecutionPda(prop0, DEFAULT_SOLAGENT_PROGRAM_ID);

    assert.notEqual(perm.toBase58(), agent1.toBase58());
    assert.notEqual(prop0.toBase58(), prop1.toBase58());
    assert.notEqual(exec0.toBase58(), prop0.toBase58());
  });

  it('encodes Anchor instructions with exact 8-byte discriminators and account metas', () => {
    const regIx = buildRegisterAgentIx({
      owner,
      agentSlug: slug,
      name: 'ResearchAgent',
      purpose: 'Verifies Devnet state',
    });
    const expectedDisc = crypto
      .createHash('sha256')
      .update('global:register_agent')
      .digest()
      .subarray(0, 8);
    assert.deepEqual(regIx.data.subarray(0, 8), expectedDisc);
    assert.equal(regIx.keys.length, 3);
    assert.equal(regIx.keys[2].pubkey.toBase58(), SystemProgram.programId.toBase58());

    const permIx = buildConfigurePermissionsIx({
      owner,
      agentSlug: slug,
      allowedPrograms: [SOLANA_MEMO_PROGRAM_ID],
      allowedInstructions: ['memo:record'],
      maxLamportsPerTx: 50_000_000,
      maxDailyTxs: 10,
      expiresAtUnix: 1_800_000_000,
      requireUserApproval: true,
    });
    assert.equal(permIx.keys.length, 4);

    const hashHex = crypto.createHash('sha256').update('test').digest('hex');
    const propIx = buildCreateProposalIx({
      owner,
      agentSlug: slug,
      nonce: 0,
      targetProgram: SOLANA_MEMO_PROGRAM_ID,
      instructionType: 'memo:record',
      lamports: 0,
      summaryHashHex: hashHex,
      expiresAtUnix: 1_800_000_000,
    });
    assert.equal(propIx.keys.length, 5);

    const approveIx = buildApproveProposalIx({ owner, agentSlug: slug, nonce: 0 });
    assert.equal(approveIx.keys.length, 4);

    const execIx = buildRecordExecutionIx({
      owner,
      agentSlug: slug,
      nonce: 0,
      txReferenceHashHex: hashHex,
      succeeded: true,
    });
    assert.equal(execIx.keys.length, 6);
  });
});
