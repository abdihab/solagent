import { PublicKey } from '@solana/web3.js';

export const SOLANA_SYSTEM_PROGRAM_ID = '11111111111111111111111111111111';
export const SOLANA_MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
export const SOLANA_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const DEFAULT_SOLAGENT_PROGRAM_ID = 'CR2Q7keSznRqumRwpzqJsoX1azm6Q23abCQANFodHjXk';

export const KNOWN_INSTRUCTION_TYPES = [
  'memo:record',
  'system:transfer',
  'solagent:register_agent',
  'solagent:configure_permissions',
  'solagent:create_proposal',
  'solagent:approve_proposal',
  'solagent:record_execution',
  'token:transfer',
] as const;

export type KnownInstructionType = (typeof KNOWN_INSTRUCTION_TYPES)[number];

export interface ProgramDescriptor {
  id: string;
  name: string;
  description: string;
  instructions: {
    type: KnownInstructionType;
    label: string;
    description: string;
    riskLevel: 'low' | 'medium' | 'high';
    transfersValue: boolean;
  }[];
}

/**
 * Returns the canonical catalog of supported Solana programs and instruction types,
 * parameterized by the active SOLAGENT Anchor program ID.
 */
export function getProgramCatalog(solagentProgramId = DEFAULT_SOLAGENT_PROGRAM_ID): ProgramDescriptor[] {
  return [
    {
      id: SOLANA_MEMO_PROGRAM_ID,
      name: 'SPL Memo Program',
      description: 'Writes verifiable UTF-8 attestations, research summaries, and audit hashes directly to Solana Devnet.',
      instructions: [
        {
          type: 'memo:record',
          label: 'Record On-Chain Memo',
          description: 'Stores an immutable research note, task verification, or audit hash on Solana Devnet.',
          riskLevel: 'low',
          transfersValue: false,
        },
      ],
    },
    {
      id: SOLANA_SYSTEM_PROGRAM_ID,
      name: 'Solana System Program',
      description: 'Native Solana account and Devnet SOL transfer program.',
      instructions: [
        {
          type: 'system:transfer',
          label: 'Transfer Devnet SOL',
          description: 'Transfers lamports from the user wallet to a specified recipient address within policy limits.',
          riskLevel: 'medium',
          transfersValue: true,
        },
      ],
    },
    {
      id: solagentProgramId,
      name: 'SOLAGENT Registry & Policy Program',
      description: 'Custom Anchor smart contract managing agent PDAs, permission policies, proposals, and execution records.',
      instructions: [
        {
          type: 'solagent:register_agent',
          label: 'Register Agent On-Chain',
          description: 'Initializes the deterministic AgentAccount PDA for this agent.',
          riskLevel: 'low',
          transfersValue: false,
        },
        {
          type: 'solagent:configure_permissions',
          label: 'Configure On-Chain Permissions',
          description: 'Updates the PermissionPolicy PDA with allowed programs, instructions, limits, and expiry.',
          riskLevel: 'medium',
          transfersValue: false,
        },
        {
          type: 'solagent:create_proposal',
          label: 'Record Action Proposal PDA',
          description: 'Anchors a proposed action hash and sequential nonce on-chain.',
          riskLevel: 'low',
          transfersValue: false,
        },
        {
          type: 'solagent:approve_proposal',
          label: 'Approve Proposal PDA',
          description: 'Records owner signature approval for an on-chain proposal.',
          riskLevel: 'low',
          transfersValue: false,
        },
        {
          type: 'solagent:record_execution',
          label: 'Record Execution Proof PDA',
          description: 'Finalizes an approved proposal and writes an immutable ExecutionRecord PDA.',
          riskLevel: 'low',
          transfersValue: false,
        },
      ],
    },
    {
      id: SOLANA_TOKEN_PROGRAM_ID,
      name: 'SPL Token Program',
      description: 'Solana Program Library fungible token standard (restricted by default unless explicitly permitted).',
      instructions: [
        {
          type: 'token:transfer',
          label: 'Transfer SPL Token',
          description: 'Transfers SPL tokens between token accounts (requires explicit permission policy allowlist).',
          riskLevel: 'high',
          transfersValue: true,
        },
      ],
    },
  ];
}

/**
 * Validates that a string is a valid base58 Solana PublicKey.
 */
export function isValidSolanaPublicKey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Builds a Solana Explorer link scoped to the active cluster.
 */
export function getSolanaExplorerTxUrl(signature: string, cluster: 'devnet' | 'mainnet-beta' | 'testnet' = 'devnet'): string {
  return cluster === 'mainnet-beta'
    ? `https://explorer.solana.com/tx/${signature}`
    : `https://explorer.solana.com/tx/${signature}?cluster=${cluster}`;
}

export function getSolanaExplorerAddressUrl(address: string, cluster: 'devnet' | 'mainnet-beta' | 'testnet' = 'devnet'): string {
  return cluster === 'mainnet-beta'
    ? `https://explorer.solana.com/address/${address}`
    : `https://explorer.solana.com/address/${address}?cluster=${cluster}`;
}
