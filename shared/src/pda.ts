import { PublicKey } from '@solana/web3.js';
import { DEFAULT_SOLAGENT_PROGRAM_ID } from './programs.js';

export interface DerivedAgentPdas {
  agentPda: string;
  agentBump: number;
  permissionPda: string;
  permissionBump: number;
}

/**
 * Encodes a non-negative integer as an 8-byte little-endian Buffer matching Rust `u64::to_le_bytes()`.
 */
export function encodeU64Le(value: number | bigint): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(BigInt(value), 0);
  return buf;
}

/**
 * Derives the deterministic AgentAccount PDA:
 * seeds = ["agent", owner_pubkey, agent_id]
 */
export function deriveAgentPda(
  ownerAddress: string,
  agentId: string,
  programId: string = DEFAULT_SOLAGENT_PROGRAM_ID
): [PublicKey, number] {
  const owner = new PublicKey(ownerAddress);
  const program = new PublicKey(programId);
  return PublicKey.findProgramAddressSync(
    [Buffer.from('agent', 'utf8'), owner.toBuffer(), Buffer.from(agentId, 'utf8')],
    program
  );
}

/**
 * Derives the deterministic PermissionPolicy PDA:
 * seeds = ["permission", agent_pda]
 */
export function derivePermissionPda(
  agentPda: PublicKey | string,
  programId: string = DEFAULT_SOLAGENT_PROGRAM_ID
): [PublicKey, number] {
  const agentKey = typeof agentPda === 'string' ? new PublicKey(agentPda) : agentPda;
  const program = new PublicKey(programId);
  return PublicKey.findProgramAddressSync(
    [Buffer.from('permission', 'utf8'), agentKey.toBuffer()],
    program
  );
}

/**
 * Derives the deterministic ActionProposal PDA:
 * seeds = ["proposal", agent_pda, nonce_u64_le]
 */
export function deriveProposalPda(
  agentPda: PublicKey | string,
  nonce: number | bigint,
  programId: string = DEFAULT_SOLAGENT_PROGRAM_ID
): [PublicKey, number] {
  const agentKey = typeof agentPda === 'string' ? new PublicKey(agentPda) : agentPda;
  const program = new PublicKey(programId);
  return PublicKey.findProgramAddressSync(
    [Buffer.from('proposal', 'utf8'), agentKey.toBuffer(), encodeU64Le(nonce)],
    program
  );
}

/**
 * Derives the deterministic ExecutionRecord PDA:
 * seeds = ["execution", proposal_pda]
 */
export function deriveExecutionPda(
  proposalPda: PublicKey | string,
  programId: string = DEFAULT_SOLAGENT_PROGRAM_ID
): [PublicKey, number] {
  const proposalKey = typeof proposalPda === 'string' ? new PublicKey(proposalPda) : proposalPda;
  const program = new PublicKey(programId);
  return PublicKey.findProgramAddressSync(
    [Buffer.from('execution', 'utf8'), proposalKey.toBuffer()],
    program
  );
}

/**
 * Convenience helper deriving both AgentAccount and PermissionPolicy PDAs for an owner + agentId.
 */
export function deriveAllAgentPdas(
  ownerAddress: string,
  agentId: string,
  programId: string = DEFAULT_SOLAGENT_PROGRAM_ID
): DerivedAgentPdas {
  const [agentPubkey, agentBump] = deriveAgentPda(ownerAddress, agentId, programId);
  const [permPubkey, permBump] = derivePermissionPda(agentPubkey, programId);
  return {
    agentPda: agentPubkey.toBase58(),
    agentBump,
    permissionPda: permPubkey.toBase58(),
    permissionBump: permBump,
  };
}
