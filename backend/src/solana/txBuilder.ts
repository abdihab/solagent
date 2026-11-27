import crypto from 'node:crypto';
import {
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import {
  Agent,
  SOLANA_MEMO_PROGRAM_ID,
  SOLANA_SYSTEM_PROGRAM_ID,
  StructuredActionPlan,
} from '@solagent/shared';
import {
  buildConfigurePermissionsIx,
  buildCreateProposalIx,
  buildRegisterAgentIx,
} from './anchorCodec.js';
import { SolanaClient } from './devnetClient.js';

export interface BuiltUnsignedTx {
  unsignedTxBase64: string;
  recentBlockhash: string;
  summaryHash: string;
}

export function computeSummaryHash(payload: Record<string, unknown>): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export async function buildUnsignedProposalTransaction(params: {
  solana: SolanaClient;
  agent: Agent;
  plan: StructuredActionPlan;
  nonce: number;
  expiresAtIso: string;
  solagentProgramId: string;
}): Promise<BuiltUnsignedTx> {
  const { solana, agent, plan, nonce, expiresAtIso, solagentProgramId } = params;
  const owner = new PublicKey(agent.ownerWallet);

  const summaryHash = computeSummaryHash({
    agentId: agent.id,
    ownerWallet: agent.ownerWallet,
    nonce,
    targetProgram: plan.targetProgram,
    instructionType: plan.instructionType,
    lamports: plan.lamports,
    recipientAddress: plan.recipientAddress,
    memoText: plan.memoText,
  });

  const tx = new Transaction();
  tx.feePayer = owner;

  if (plan.instructionType === 'memo:record' && plan.targetProgram === SOLANA_MEMO_PROGRAM_ID) {
    const memoPayload = plan.memoText || `SOLAGENT|${agent.name}|n=${nonce}`;
    tx.add(
      new TransactionInstruction({
        programId: new PublicKey(SOLANA_MEMO_PROGRAM_ID),
        keys: [{ pubkey: owner, isSigner: true, isWritable: false }],
        data: Buffer.from(memoPayload, 'utf8'),
      })
    );
  } else if (
    plan.instructionType === 'system:transfer' &&
    plan.targetProgram === SOLANA_SYSTEM_PROGRAM_ID
  ) {
    if (!plan.recipientAddress) {
      throw new Error('Recipient public key is required for system:transfer');
    }
    tx.add(
      SystemProgram.transfer({
        fromPubkey: owner,
        toPubkey: new PublicKey(plan.recipientAddress),
        lamports: plan.lamports,
      })
    );
  } else if (plan.targetProgram === solagentProgramId) {
    const status = await solana.getNetworkStatus(solagentProgramId);
    if (!status.anchorProgramDeployed) {
      throw new Error(
        `Custom Anchor program ${solagentProgramId} is not yet deployed on ${solana.rpcUrl}. Deploy blockchain/programs/solagent to Devnet or use devnet_native mode (Memo / System Transfer).`
      );
    }

    if (plan.instructionType === 'solagent:register_agent') {
      tx.add(
        buildRegisterAgentIx({
          owner,
          agentSlug: agent.agentSlug,
          name: agent.name,
          purpose: agent.purpose,
          programId: solagentProgramId,
        })
      );
    } else if (plan.instructionType === 'solagent:configure_permissions' && agent.permissions) {
      const expUnix = agent.permissions.expiresAt
        ? Math.floor(new Date(agent.permissions.expiresAt).getTime() / 1000)
        : 0;
      tx.add(
        buildConfigurePermissionsIx({
          owner,
          agentSlug: agent.agentSlug,
          allowedPrograms: agent.permissions.allowedPrograms,
          allowedInstructions: agent.permissions.allowedInstructions,
          maxLamportsPerTx: agent.permissions.maxLamportsPerTx,
          maxDailyTxs: agent.permissions.maxDailyTxs,
          expiresAtUnix: expUnix,
          requireUserApproval: true,
          programId: solagentProgramId,
        })
      );
    } else if (plan.instructionType === 'solagent:create_proposal') {
      tx.add(
        buildCreateProposalIx({
          owner,
          agentSlug: agent.agentSlug,
          nonce,
          targetProgram: plan.targetProgram,
          instructionType: plan.instructionType,
          lamports: plan.lamports,
          summaryHashHex: summaryHash,
          expiresAtUnix: Math.floor(new Date(expiresAtIso).getTime() / 1000),
          programId: solagentProgramId,
        })
      );
    } else {
      throw new Error(`Unsupported Anchor instruction type: ${plan.instructionType}`);
    }
  } else {
    throw new Error(
      `Instruction "${plan.instructionType}" on program ${plan.targetProgram} cannot be serialized as an unsigned Devnet transaction.`
    );
  }

  const { blockhash } = await solana.getLatestBlockhash();
  tx.recentBlockhash = blockhash;

  const serialized = tx.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });

  return {
    unsignedTxBase64: serialized.toString('base64'),
    recentBlockhash: blockhash,
    summaryHash,
  };
}

export async function buildAnchorSyncTransaction(params: {
  solana: SolanaClient;
  agent: Agent;
  kind: 'register_agent' | 'configure_permissions';
  solagentProgramId: string;
}): Promise<{ unsignedTxBase64: string; recentBlockhash: string }> {
  const status = await params.solana.getNetworkStatus(params.solagentProgramId);
  if (!status.anchorProgramDeployed) {
    throw new Error(
      `Anchor program ${params.solagentProgramId} is not deployed on ${params.solana.rpcUrl}. Run blockchain/scripts/deploy-devnet.sh first.`
    );
  }

  const owner = new PublicKey(params.agent.ownerWallet);
  const tx = new Transaction();
  tx.feePayer = owner;

  if (params.kind === 'register_agent') {
    tx.add(
      buildRegisterAgentIx({
        owner,
        agentSlug: params.agent.agentSlug,
        name: params.agent.name,
        purpose: params.agent.purpose,
        programId: params.solagentProgramId,
      })
    );
  } else {
    if (!params.agent.permissions) {
      throw new Error('Agent has no permissions configured.');
    }
    const expUnix = params.agent.permissions.expiresAt
      ? Math.floor(new Date(params.agent.permissions.expiresAt).getTime() / 1000)
      : 0;
    tx.add(
      buildConfigurePermissionsIx({
        owner,
        agentSlug: params.agent.agentSlug,
        allowedPrograms: params.agent.permissions.allowedPrograms,
        allowedInstructions: params.agent.permissions.allowedInstructions,
        maxLamportsPerTx: params.agent.permissions.maxLamportsPerTx,
        maxDailyTxs: params.agent.permissions.maxDailyTxs,
        expiresAtUnix: expUnix,
        requireUserApproval: true,
        programId: params.solagentProgramId,
      })
    );
  }

  const { blockhash } = await params.solana.getLatestBlockhash();
  tx.recentBlockhash = blockhash;

  return {
    unsignedTxBase64: tx
      .serialize({ requireAllSignatures: false, verifySignatures: false })
      .toString('base64'),
    recentBlockhash: blockhash,
  };
}
