import crypto from 'node:crypto';
import { PublicKey, SystemProgram, TransactionInstruction } from '@solana/web3.js';
import {
  DEFAULT_SOLAGENT_PROGRAM_ID,
  deriveAgentPda,
  deriveExecutionPda,
  derivePermissionPda,
  deriveProposalPda,
  encodeU64Le,
} from '@solagent/shared';

function anchorDiscriminator(instructionName: string): Buffer {
  return crypto
    .createHash('sha256')
    .update(`global:${instructionName}`)
    .digest()
    .subarray(0, 8);
}

function encodeBorshString(value: string): Buffer {
  const bytes = Buffer.from(value, 'utf8');
  const len = Buffer.alloc(4);
  len.writeUInt32LE(bytes.length, 0);
  return Buffer.concat([len, bytes]);
}

function encodeBorshVecPubkey(keys: PublicKey[]): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32LE(keys.length, 0);
  return Buffer.concat([len, ...keys.map((k) => k.toBuffer())]);
}

function encodeBorshVecString(items: string[]): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32LE(items.length, 0);
  return Buffer.concat([len, ...items.map(encodeBorshString)]);
}

function encodeU16Le(value: number): Buffer {
  const buf = Buffer.alloc(2);
  buf.writeUInt16LE(value, 0);
  return buf;
}

function encodeI64Le(value: number | bigint): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigInt64LE(BigInt(value), 0);
  return buf;
}

function encodeBool(value: boolean): Buffer {
  return Buffer.from([value ? 1 : 0]);
}

/**
 * Builds an Anchor `register_agent` instruction matching `blockchain/programs/solagent/src/lib.rs`.
 */
export function buildRegisterAgentIx(params: {
  owner: PublicKey;
  agentSlug: string;
  name: string;
  purpose: string;
  programId?: string;
}): TransactionInstruction {
  const pidStr = params.programId || DEFAULT_SOLAGENT_PROGRAM_ID;
  const programId = new PublicKey(pidStr);
  const [agentPda] = deriveAgentPda(params.owner.toBase58(), params.agentSlug, pidStr);

  const data = Buffer.concat([
    anchorDiscriminator('register_agent'),
    encodeBorshString(params.agentSlug),
    encodeBorshString(params.name),
    encodeBorshString(params.purpose),
  ]);

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: agentPda, isSigner: false, isWritable: true },
      { pubkey: params.owner, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

/**
 * Builds an Anchor `configure_permissions` instruction matching `lib.rs`.
 */
export function buildConfigurePermissionsIx(params: {
  owner: PublicKey;
  agentSlug: string;
  allowedPrograms: string[];
  allowedInstructions: string[];
  maxLamportsPerTx: number;
  maxDailyTxs: number;
  expiresAtUnix: number;
  requireUserApproval: boolean;
  programId?: string;
}): TransactionInstruction {
  const pidStr = params.programId || DEFAULT_SOLAGENT_PROGRAM_ID;
  const programId = new PublicKey(pidStr);
  const [agentPda] = deriveAgentPda(params.owner.toBase58(), params.agentSlug, pidStr);
  const [permissionPda] = derivePermissionPda(agentPda, pidStr);

  const data = Buffer.concat([
    anchorDiscriminator('configure_permissions'),
    encodeBorshVecPubkey(params.allowedPrograms.map((p) => new PublicKey(p))),
    encodeBorshVecString(params.allowedInstructions),
    encodeU64Le(params.maxLamportsPerTx),
    encodeU16Le(params.maxDailyTxs),
    encodeI64Le(params.expiresAtUnix),
    encodeBool(params.requireUserApproval),
  ]);

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: agentPda, isSigner: false, isWritable: false },
      { pubkey: permissionPda, isSigner: false, isWritable: true },
      { pubkey: params.owner, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

/**
 * Builds an Anchor `create_proposal` instruction matching `lib.rs`.
 */
export function buildCreateProposalIx(params: {
  owner: PublicKey;
  agentSlug: string;
  nonce: number;
  targetProgram: string;
  instructionType: string;
  lamports: number;
  summaryHashHex: string;
  expiresAtUnix: number;
  programId?: string;
}): TransactionInstruction {
  const pidStr = params.programId || DEFAULT_SOLAGENT_PROGRAM_ID;
  const programId = new PublicKey(pidStr);
  const [agentPda] = deriveAgentPda(params.owner.toBase58(), params.agentSlug, pidStr);
  const [permissionPda] = derivePermissionPda(agentPda, pidStr);
  const [proposalPda] = deriveProposalPda(agentPda, params.nonce, pidStr);

  const hashBuf = Buffer.from(params.summaryHashHex, 'hex');
  if (hashBuf.length !== 32) {
    throw new Error('summaryHashHex must decode to exactly 32 bytes');
  }

  const data = Buffer.concat([
    anchorDiscriminator('create_proposal'),
    encodeU64Le(params.nonce),
    new PublicKey(params.targetProgram).toBuffer(),
    encodeBorshString(params.instructionType),
    encodeU64Le(params.lamports),
    hashBuf,
    encodeI64Le(params.expiresAtUnix),
  ]);

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: agentPda, isSigner: false, isWritable: true },
      { pubkey: permissionPda, isSigner: false, isWritable: true },
      { pubkey: proposalPda, isSigner: false, isWritable: true },
      { pubkey: params.owner, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

/**
 * Builds an Anchor `approve_proposal` instruction matching `lib.rs`.
 */
export function buildApproveProposalIx(params: {
  owner: PublicKey;
  agentSlug: string;
  nonce: number;
  programId?: string;
}): TransactionInstruction {
  const pidStr = params.programId || DEFAULT_SOLAGENT_PROGRAM_ID;
  const programId = new PublicKey(pidStr);
  const [agentPda] = deriveAgentPda(params.owner.toBase58(), params.agentSlug, pidStr);
  const [permissionPda] = derivePermissionPda(agentPda, pidStr);
  const [proposalPda] = deriveProposalPda(agentPda, params.nonce, pidStr);

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: agentPda, isSigner: false, isWritable: true },
      { pubkey: permissionPda, isSigner: false, isWritable: true },
      { pubkey: proposalPda, isSigner: false, isWritable: true },
      { pubkey: params.owner, isSigner: true, isWritable: false },
    ],
    data: anchorDiscriminator('approve_proposal'),
  });
}

/**
 * Builds an Anchor `record_execution` instruction matching `lib.rs`.
 */
export function buildRecordExecutionIx(params: {
  owner: PublicKey;
  agentSlug: string;
  nonce: number;
  txReferenceHashHex: string;
  succeeded: boolean;
  programId?: string;
}): TransactionInstruction {
  const pidStr = params.programId || DEFAULT_SOLAGENT_PROGRAM_ID;
  const programId = new PublicKey(pidStr);
  const [agentPda] = deriveAgentPda(params.owner.toBase58(), params.agentSlug, pidStr);
  const [permissionPda] = derivePermissionPda(agentPda, pidStr);
  const [proposalPda] = deriveProposalPda(agentPda, params.nonce, pidStr);
  const [executionPda] = deriveExecutionPda(proposalPda, pidStr);

  const hashBuf = Buffer.from(params.txReferenceHashHex, 'hex');
  if (hashBuf.length !== 32) {
    throw new Error('txReferenceHashHex must decode to exactly 32 bytes');
  }

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: agentPda, isSigner: false, isWritable: true },
      { pubkey: permissionPda, isSigner: false, isWritable: true },
      { pubkey: proposalPda, isSigner: false, isWritable: true },
      { pubkey: executionPda, isSigner: false, isWritable: true },
      { pubkey: params.owner, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([
      anchorDiscriminator('record_execution'),
      hashBuf,
      encodeBool(params.succeeded),
    ]),
  });
}
