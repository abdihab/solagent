import { z } from 'zod';
import { isValidSolanaPublicKey } from './programs.js';

export type AgentStatus = 'active' | 'paused' | 'revoked';

export type ProposalStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'executed'
  | 'expired'
  | 'blocked';

export const SolanaPubkeySchema = z
  .string()
  .trim()
  .min(32)
  .max(44)
  .refine(isValidSolanaPublicKey, { message: 'Invalid Solana base58 public key' });

export const CreateAgentSchema = z.object({
  name: z.string().trim().min(2, 'Agent name must be at least 2 characters').max(64),
  purpose: z.string().trim().min(5, 'Purpose must be at least 5 characters').max(256),
  behaviorPrompt: z.string().trim().min(5).max(1000).optional(),
  ownerWallet: SolanaPubkeySchema,
  initialPermissions: z
    .object({
      allowedPrograms: z.array(SolanaPubkeySchema).min(1).max(8),
      allowedInstructions: z.array(z.string().trim().min(2).max(40)).min(1).max(16),
      maxLamportsPerTx: z.number().int().min(0).max(10_000_000_000),
      maxDailyTxs: z.number().int().min(1).max(500),
      expiresAt: z.string().datetime().nullable().optional(),
      requireUserApproval: z.literal(true).default(true),
    })
    .optional(),
});

export const UpdateAgentSchema = z.object({
  name: z.string().trim().min(2).max(64).optional(),
  purpose: z.string().trim().min(5).max(256).optional(),
  behaviorPrompt: z.string().trim().min(5).max(1000).optional(),
  status: z.enum(['active', 'paused', 'revoked']).optional(),
});

export const UpdatePermissionsSchema = z.object({
  allowedPrograms: z.array(SolanaPubkeySchema).min(1).max(8),
  allowedInstructions: z.array(z.string().trim().min(2).max(40)).min(1).max(16),
  maxLamportsPerTx: z.number().int().min(0).max(10_000_000_000),
  maxDailyTxs: z.number().int().min(1).max(500),
  expiresAt: z.string().datetime().nullable(),
  // Security invariant: SOLAGENT requires user approval and never allows AI autonomous signing.
  requireUserApproval: z.literal(true),
});

export const CreateTaskProposalSchema = z.object({
  taskPrompt: z.string().trim().min(3, 'Task prompt is required').max(1500),
  executionMode: z.enum(['devnet_native', 'anchor_registry']).default('devnet_native'),
  expiresInMinutes: z.number().int().min(1).max(1440).default(30),
});

export const RejectProposalSchema = z.object({
  reason: z.string().trim().max(300).optional(),
  ownerWallet: SolanaPubkeySchema,
});

export const ConfirmExecutionSchema = z.object({
  signature: z.string().trim().min(64).max(120),
  ownerWallet: SolanaPubkeySchema,
});

export interface PermissionPolicy {
  id: string;
  agentId: string;
  permissionPda: string;
  allowedPrograms: string[];
  allowedInstructions: string[];
  maxLamportsPerTx: number;
  maxDailyTxs: number;
  dailyTxCount: number;
  dailyWindowStart: string;
  expiresAt: string | null;
  requireUserApproval: boolean;
  onChainSynced: boolean;
  lastSyncSignature: string | null;
  updatedAt: string;
}

export interface Agent {
  id: string;
  agentSlug: string;
  name: string;
  purpose: string;
  behaviorPrompt: string;
  ownerWallet: string;
  agentPda: string;
  status: AgentStatus;
  nonce: number;
  onChainRegistered: boolean;
  registrationTxSignature: string | null;
  createdAt: string;
  updatedAt: string;
  permissions?: PermissionPolicy;
}

export interface PermissionCheckItem {
  rule: string;
  passed: boolean;
  detail: string;
}

export interface PermissionCheckResult {
  allowed: boolean;
  reasons: string[];
  checks: PermissionCheckItem[];
  remainingDailyTxs: number;
}

export interface StructuredActionPlan {
  targetProgram: string;
  instructionType: string;
  lamports: number;
  recipientAddress: string | null;
  memoText: string | null;
  explanation: string;
  riskSummary: string;
  aiConfidence: number;
  providerUsed: string;
  outOfScopeDetected: boolean;
  parameters: Record<string, unknown>;
}

export interface ActionProposal {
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
  txSignature: string | null;
  explorerUrl: string | null;
  rejectionReason: string | null;
  expiresAt: string;
  createdAt: string;
  approvedAt: string | null;
  executedAt: string | null;
}

export interface ActivityLogEntry {
  id: string;
  agentId: string;
  agentName?: string;
  proposalId: string | null;
  eventType:
    | 'agent_created'
    | 'agent_status_changed'
    | 'permissions_updated'
    | 'proposal_generated'
    | 'proposal_blocked'
    | 'proposal_approved'
    | 'proposal_rejected'
    | 'transaction_confirmed'
    | 'transaction_failed';
  summary: string;
  txSignature: string | null;
  explorerUrl: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface DashboardMetrics {
  totalAgents: number;
  activeAgents: number;
  pendingApprovals: number;
  completedActions: number;
  rejectedActions: number;
  blockedActions: number;
  confirmedOnChainCount: number;
}

export interface SystemDiagnostics {
  cluster: 'devnet' | 'mainnet-beta' | 'testnet';
  rpcUrl: string;
  rpcReachable: boolean;
  rpcSlot: number | null;
  solagentProgramId: string;
  anchorProgramDeployed: boolean;
  databaseDriver: 'sqlite' | 'postgres';
  databaseProvider: 'sqlite' | 'postgres' | 'supabase';
  aiConfigured: boolean;
  activeAiProvider: 'gemini' | 'openai' | 'heuristic';
  activeAiModel: string;
}
