import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Duplex } from 'node:stream';
import { Express } from 'express';
import { Keypair } from '@solana/web3.js';
import { SOLANA_MEMO_PROGRAM_ID, SOLANA_SYSTEM_PROGRAM_ID } from '@solagent/shared';
import { AppInstance, createApp } from '../app.js';
import { SolanaClient } from '../solana/devnetClient.js';

function createStubSolanaClient(shouldVerifyPass = true): SolanaClient {
  const fakeBlockhash = Keypair.generate().publicKey.toBase58();
  return {
    rpcUrl: 'https://api.devnet.solana.com',
    async getNetworkStatus() {
      return { rpcReachable: true, slot: 340_123_456, anchorProgramDeployed: false };
    },
    async getWalletBalance() {
      return { lamports: 2_000_000_000, sol: 2 };
    },
    async getLatestBlockhash() {
      return { blockhash: fakeBlockhash, lastValidBlockHeight: 1000 };
    },
    async verifyConfirmedTransaction() {
      if (!shouldVerifyPass) {
        throw new Error('Transaction failed on Solana Devnet');
      }
      return {
        confirmed: true,
        slot: 340_123_500,
        blockTime: Math.floor(Date.now() / 1000),
        feeLamports: 5000,
        programIds: [SOLANA_MEMO_PROGRAM_ID],
      };
    },
    async inspectSignature() {
      return {
        found: true,
        confirmed: true,
        err: null,
        slot: 340_123_500,
        blockTime: Math.floor(Date.now() / 1000),
        feeLamports: 5000,
        programIds: [SOLANA_MEMO_PROGRAM_ID],
      };
    },
  };
}

/**
 * Invokes an Express app in-process without opening a TCP socket.
 */
async function invokeApp(
  app: Express,
  method: string,
  urlPath: string,
  body?: unknown
): Promise<{ status: number; data: any }> {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? Buffer.from(JSON.stringify(body), 'utf8') : null;
    const socket = new Duplex({
      read() {},
      write(_chunk, _enc, cb) {
        cb();
      },
    }) as any;
    socket.remoteAddress = '127.0.0.1';
    socket.encrypted = false;

    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = urlPath;
    req.headers = {
      host: 'localhost',
      'content-type': 'application/json',
      ...(payload ? { 'content-length': String(payload.length) } : {}),
    };

    const res = new http.ServerResponse(req);
    const chunks: Buffer[] = [];

    const origWrite = res.write.bind(res) as any;
    const origEnd = res.end.bind(res) as any;

    res.write = ((chunk: unknown, ...rest: any[]) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      return origWrite(chunk, ...rest);
    }) as any;

    res.end = ((chunk?: unknown, ...rest: any[]) => {
      if (chunk && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      const result = origEnd(chunk, ...rest);
      try {
        resolve({
          status: res.statusCode,
          data: raw ? JSON.parse(raw) : {},
        });
      } catch {
        resolve({ status: res.statusCode, data: raw });
      }
      return result;
    }) as any;

    res.on('error', reject);

    if (payload) {
      req.push(payload);
    }
    req.push(null);

    app(req, res);
  });
}

describe('SOLAGENT Backend REST API & Security Flow', () => {
  const ownerWallet = Keypair.generate().publicKey.toBase58();
  const attackerWallet = Keypair.generate().publicKey.toBase58();
  let appInstance: AppInstance;

  before(async () => {
    appInstance = await createApp({
      config: {
        sqlitePath: ':memory:',
        databaseUrl: '',
        aiProvider: 'heuristic',
      },
      solanaClient: createStubSolanaClient(true),
    });
  });

  after(async () => {
    await appInstance.close();
  });

  it('runs the full ResearchAgent workflow: create -> block out-of-scope -> approve -> confirm -> reject replay', async () => {
    // 1. Health endpoint
    const health = await invokeApp(appInstance.app, 'GET', '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);

    // 2. Create ResearchAgent
    const created = await invokeApp(appInstance.app, 'POST', '/api/agents', {
      name: 'ResearchAgent',
      purpose: 'Performs Solana Devnet protocol verification and writes on-chain memo attestations.',
      ownerWallet,
    });
    assert.equal(created.status, 201);
    const agentId = created.data.agent.id;
    assert.equal(created.data.agent.name, 'ResearchAgent');
    assert.ok(created.data.agent.agentPda);

    // 3. Ask agent to perform an UNAUTHORIZED transfer -> must be blocked
    const blockedProp = await invokeApp(
      appInstance.app,
      'POST',
      `/api/agents/${agentId}/proposals`,
      {
        taskPrompt: `Send 0.01 SOL to ${attackerWallet}`,
        executionMode: 'devnet_native',
      }
    );
    assert.equal(blockedProp.status, 201);
    assert.equal(blockedProp.data.proposal.status, 'blocked');
    assert.equal(blockedProp.data.proposal.unsignedTxBase64, null);

    // Trying to approve a blocked proposal must fail with 409
    const badApprove = await invokeApp(
      appInstance.app,
      'POST',
      `/api/proposals/${blockedProp.data.proposal.id}/approve`,
      { ownerWallet }
    );
    assert.equal(badApprove.status, 409);

    // 4. Ask agent to perform a PERMITTED memo attestation task
    const okProp = await invokeApp(
      appInstance.app,
      'POST',
      `/api/agents/${agentId}/proposals`,
      {
        taskPrompt: 'Analyze Devnet validator health and record a verifiable attestation memo.',
        executionMode: 'devnet_native',
      }
    );
    assert.equal(okProp.status, 201);
    assert.equal(okProp.data.proposal.status, 'pending');
    assert.equal(okProp.data.proposal.targetProgram, SOLANA_MEMO_PROGRAM_ID);
    assert.ok(okProp.data.proposal.unsignedTxBase64);

    const proposalId = okProp.data.proposal.id;

    // 5. Attacker wallet cannot approve
    const attackerApprove = await invokeApp(
      appInstance.app,
      'POST',
      `/api/proposals/${proposalId}/approve`,
      { ownerWallet: attackerWallet }
    );
    assert.equal(attackerApprove.status, 403);

    // 6. Cannot confirm before approval
    const sampleSig = '5'.repeat(88);
    const earlyConfirm = await invokeApp(
      appInstance.app,
      'POST',
      `/api/proposals/${proposalId}/confirm`,
      { signature: sampleSig, ownerWallet }
    );
    assert.equal(earlyConfirm.status, 409);

    // 7. Owner approves -> gets fresh unsigned transaction
    const approved = await invokeApp(
      appInstance.app,
      'POST',
      `/api/proposals/${proposalId}/approve`,
      { ownerWallet }
    );
    assert.equal(approved.status, 200);
    assert.equal(approved.data.proposal.status, 'approved');
    assert.ok(approved.data.unsignedTxBase64);

    // 8. Owner confirms execution with Devnet signature
    const confirmed = await invokeApp(
      appInstance.app,
      'POST',
      `/api/proposals/${proposalId}/confirm`,
      { signature: sampleSig, ownerWallet }
    );
    assert.equal(confirmed.status, 200);
    assert.equal(confirmed.data.proposal.status, 'executed');
    assert.ok(confirmed.data.explorerUrl.includes('cluster=devnet'));

    // 9. Replaying same signature on another proposal must fail
    const okProp2 = await invokeApp(
      appInstance.app,
      'POST',
      `/api/agents/${agentId}/proposals`,
      {
        taskPrompt: 'Record second attestation memo.',
        executionMode: 'devnet_native',
      }
    );
    await invokeApp(
      appInstance.app,
      'POST',
      `/api/proposals/${okProp2.data.proposal.id}/approve`,
      { ownerWallet }
    );
    const replayConfirm = await invokeApp(
      appInstance.app,
      'POST',
      `/api/proposals/${okProp2.data.proposal.id}/confirm`,
      { signature: sampleSig, ownerWallet }
    );
    assert.equal(replayConfirm.status, 409);

    // 10. Rejecting permission policy with requireUserApproval=false must fail validation
    const invalidPerm = await invokeApp(
      appInstance.app,
      'PUT',
      `/api/agents/${agentId}/permissions`,
      {
        allowedPrograms: [SOLANA_SYSTEM_PROGRAM_ID],
        allowedInstructions: ['system:transfer'],
        maxLamportsPerTx: 1000000,
        maxDailyTxs: 5,
        expiresAt: null,
        requireUserApproval: false,
      }
    );
    assert.equal(invalidPerm.status, 400);

    // 11. Dashboard metrics match real database counts
    const dash = await invokeApp(appInstance.app, 'GET', '/api/dashboard');
    assert.equal(dash.status, 200);
    assert.equal(dash.data.metrics.totalAgents, 1);
    assert.equal(dash.data.metrics.completedActions, 1);
    assert.equal(dash.data.metrics.blockedActions, 1);
  });

  it('never marks a proposal executed if Devnet RPC verification fails', async () => {
    const failingApp = await createApp({
      config: {
        sqlitePath: ':memory:',
        databaseUrl: '',
        aiProvider: 'heuristic',
      },
      solanaClient: createStubSolanaClient(false),
    });

    try {
      const created = await invokeApp(failingApp.app, 'POST', '/api/agents', {
        name: 'VerifyGuardAgent',
        purpose: 'Tests that failed Solana confirmations never mark executed.',
        ownerWallet,
      });
      const prop = await invokeApp(
        failingApp.app,
        'POST',
        `/api/agents/${created.data.agent.id}/proposals`,
        {
          taskPrompt: 'Record attestation memo.',
          executionMode: 'devnet_native',
        }
      );
      await invokeApp(failingApp.app, 'POST', `/api/proposals/${prop.data.proposal.id}/approve`, {
        ownerWallet,
      });
      const failedConfirm = await invokeApp(
        failingApp.app,
        'POST',
        `/api/proposals/${prop.data.proposal.id}/confirm`,
        { signature: '6'.repeat(88), ownerWallet }
      );
      assert.equal(failedConfirm.status, 400);

      const reloaded = await invokeApp(
        failingApp.app,
        'GET',
        `/api/proposals/${prop.data.proposal.id}`
      );
      assert.equal(reloaded.data.proposal.status, 'approved');
      assert.equal(reloaded.data.proposal.txSignature, null);
    } finally {
      await failingApp.close();
    }
  });
});
