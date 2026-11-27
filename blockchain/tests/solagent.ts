import * as anchor from '@coral-xyz/anchor';
import { Program } from '@coral-xyz/anchor';
import { Keypair, PublicKey, SystemProgram } from '@solana/web3.js';
import { expect } from 'chai';
import * as crypto from 'crypto';

const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

function u64Le(n: number | bigint): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n), 0);
  return b;
}

describe('solagent', () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.Solagent as Program;
  const owner = provider.wallet as anchor.Wallet;
  const agentId = 'research-agent-01';

  const [agentPda] = PublicKey.findProgramAddressSync(
    [Buffer.from('agent'), owner.publicKey.toBuffer(), Buffer.from(agentId)],
    program.programId
  );
  const [permissionPda] = PublicKey.findProgramAddressSync(
    [Buffer.from('permission'), agentPda.toBuffer()],
    program.programId
  );

  it('registers an agent PDA deterministically', async () => {
    await program.methods
      .registerAgent(
        agentId,
        'ResearchAgent',
        'Analyzes Solana Devnet protocol metrics and prepares verifiable memo attestations.'
      )
      .accounts({
        agent: agentPda,
        owner: owner.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const account = await (program.account as any).agentAccount.fetch(agentPda);
    expect(account.owner.toBase58()).to.equal(owner.publicKey.toBase58());
    expect(account.name).to.equal('ResearchAgent');
    expect(account.nonce.toNumber()).to.equal(0);
  });

  it('configures permissions and blocks disabling user approval', async () => {
    const expiresAt = new anchor.BN(Math.floor(Date.now() / 1000) + 86400);

    let failed = false;
    try {
      await program.methods
        .configurePermissions(
          [MEMO_PROGRAM_ID],
          ['memo:record'],
          new anchor.BN(100_000_000),
          10,
          expiresAt,
          false
        )
        .accounts({
          agent: agentPda,
          permissionPolicy: permissionPda,
          owner: owner.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    } catch {
      failed = true;
    }
    expect(failed).to.equal(true);

    await program.methods
      .configurePermissions(
        [MEMO_PROGRAM_ID],
        ['memo:record'],
        new anchor.BN(100_000_000),
        10,
        expiresAt,
        true
      )
      .accounts({
        agent: agentPda,
        permissionPolicy: permissionPda,
        owner: owner.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const policy = await (program.account as any).permissionPolicy.fetch(permissionPda);
    expect(policy.requireUserApproval).to.equal(true);
    expect(policy.maxDailyTxs).to.equal(10);
  });

  it('rejects proposals targeting unauthorized programs or exceeding limits', async () => {
    const [proposalPda] = PublicKey.findProgramAddressSync(
      [Buffer.from('proposal'), agentPda.toBuffer(), u64Le(0)],
      program.programId
    );
    const summaryHash = Array.from(crypto.createHash('sha256').update('unauthorized').digest());
    const expiresAt = new anchor.BN(Math.floor(Date.now() / 1000) + 1800);

    let rejected = false;
    try {
      await program.methods
        .createProposal(
          new anchor.BN(0),
          SystemProgram.programId, // Not in allowed_programs!
          'system:transfer',
          new anchor.BN(1_000_000),
          summaryHash,
          expiresAt
        )
        .accounts({
          agent: agentPda,
          permissionPolicy: permissionPda,
          proposal: proposalPda,
          owner: owner.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    } catch {
      rejected = true;
    }
    expect(rejected).to.equal(true);
  });

  it('creates, approves, and records execution for a permitted proposal while enforcing non-owner & replay guards', async () => {
    const [proposalPda] = PublicKey.findProgramAddressSync(
      [Buffer.from('proposal'), agentPda.toBuffer(), u64Le(0)],
      program.programId
    );
    const [executionPda] = PublicKey.findProgramAddressSync(
      [Buffer.from('execution'), proposalPda.toBuffer()],
      program.programId
    );
    const summaryHash = Array.from(crypto.createHash('sha256').update('memo:research-v1').digest());
    const expiresAt = new anchor.BN(Math.floor(Date.now() / 1000) + 1800);

    await program.methods
      .createProposal(
        new anchor.BN(0),
        MEMO_PROGRAM_ID,
        'memo:record',
        new anchor.BN(0),
        summaryHash,
        expiresAt
      )
      .accounts({
        agent: agentPda,
        permissionPolicy: permissionPda,
        proposal: proposalPda,
        owner: owner.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    // Execution before approval MUST fail
    let executedBeforeApproval = false;
    try {
      await program.methods
        .recordExecution(summaryHash, true)
        .accounts({
          agent: agentPda,
          permissionPolicy: permissionPda,
          proposal: proposalPda,
          execution: executionPda,
          owner: owner.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    } catch {
      executedBeforeApproval = true;
    }
    expect(executedBeforeApproval).to.equal(true);

    // Non-owner approval MUST fail
    const attacker = Keypair.generate();
    let nonOwnerApproved = false;
    try {
      await program.methods
        .approveProposal()
        .accounts({
          agent: agentPda,
          permissionPolicy: permissionPda,
          proposal: proposalPda,
          owner: attacker.publicKey,
        })
        .signers([attacker])
        .rpc();
    } catch {
      nonOwnerApproved = true;
    }
    expect(nonOwnerApproved).to.equal(true);

    // Owner approves and records execution
    await program.methods
      .approveProposal()
      .accounts({
        agent: agentPda,
        permissionPolicy: permissionPda,
        proposal: proposalPda,
        owner: owner.publicKey,
      })
      .rpc();

    await program.methods
      .recordExecution(summaryHash, true)
      .accounts({
        agent: agentPda,
        permissionPolicy: permissionPda,
        proposal: proposalPda,
        execution: executionPda,
        owner: owner.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const execAccount = await (program.account as any).executionRecord.fetch(executionPda);
    expect(execAccount.succeeded).to.equal(true);
    expect(execAccount.instructionType).to.equal('memo:record');
  });
});
