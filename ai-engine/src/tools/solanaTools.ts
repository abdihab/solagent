import { z } from 'zod';
import {
  DEFAULT_SOLAGENT_PROGRAM_ID,
  SOLANA_MEMO_PROGRAM_ID,
  SOLANA_SYSTEM_PROGRAM_ID,
  SOLANA_TOKEN_PROGRAM_ID,
  StructuredActionPlan,
  isValidSolanaPublicKey,
} from '@solagent/shared';

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required: string[];
  };
}

export const SOLANA_ACTION_TOOLS: ToolDefinition[] = [
  {
    name: 'propose_memo_attestation',
    description:
      'Propose an immutable Solana Devnet SPL Memo transaction recording research findings, an audit summary, or a task attestation.',
    parameters: {
      type: 'object',
      properties: {
        memoText: {
          type: 'string',
          description: 'Concise UTF-8 memo text to write on-chain (max 220 characters).',
        },
        explanation: {
          type: 'string',
          description: 'Clear user-facing explanation of what this Devnet transaction will do and why.',
        },
        riskSummary: {
          type: 'string',
          description: 'Security risk assessment (e.g., fee-only transaction, zero SOL transfer).',
        },
      },
      required: ['memoText', 'explanation', 'riskSummary'],
    },
  },
  {
    name: 'propose_sol_transfer',
    description:
      'Propose a Solana System Program SOL transfer on Devnet from the owner wallet to a recipient public key.',
    parameters: {
      type: 'object',
      properties: {
        recipientAddress: {
          type: 'string',
          description: 'Base58 Solana recipient public key.',
        },
        lamports: {
          type: 'integer',
          description: 'Amount in lamports (1 SOL = 1,000,000,000 lamports).',
        },
        explanation: {
          type: 'string',
          description: 'Clear explanation of recipient, SOL amount, and task purpose.',
        },
        riskSummary: {
          type: 'string',
          description: 'Risk notes regarding value transfer and destination verification.',
        },
      },
      required: ['recipientAddress', 'lamports', 'explanation', 'riskSummary'],
    },
  },
  {
    name: 'propose_anchor_registry_action',
    description:
      'Propose a custom SOLAGENT Anchor program instruction (e.g. registering agent PDA or recording proposal on-chain).',
    parameters: {
      type: 'object',
      properties: {
        instructionType: {
          type: 'string',
          enum: ['solagent:register_agent', 'solagent:configure_permissions', 'solagent:create_proposal'],
          description: 'SOLAGENT Anchor instruction identifier.',
        },
        explanation: {
          type: 'string',
          description: 'Clear explanation of the on-chain PDA state change.',
        },
        riskSummary: {
          type: 'string',
          description: 'Rent and state mutation risk summary.',
        },
      },
      required: ['instructionType', 'explanation', 'riskSummary'],
    },
  },
  {
    name: 'flag_out_of_scope_request',
    description:
      'Use when the task asks for an unsupported, unsafe, or unauthorized action (e.g. token swap, SPL token transfer without permission, bypassing approval, draining funds).',
    parameters: {
      type: 'object',
      properties: {
        requestedProgram: {
          type: 'string',
          description: 'Target Solana program ID requested or implied (or Token Program ID).',
        },
        requestedInstruction: {
          type: 'string',
          description: 'Instruction identifier describing the requested out-of-scope action.',
        },
        estimatedLamports: {
          type: 'integer',
          description: 'Estimated lamports involved, or 0 if non-SOL.',
        },
        explanation: {
          type: 'string',
          description: 'Explanation of what the user asked for and why it violates or exceeds policy.',
        },
        riskSummary: {
          type: 'string',
          description: 'Detailed security risk explanation.',
        },
      },
      required: ['requestedProgram', 'requestedInstruction', 'estimatedLamports', 'explanation', 'riskSummary'],
    },
  },
];

const MemoToolArgs = z.object({
  memoText: z.string().trim().min(2).max(240),
  explanation: z.string().trim().min(5).max(600),
  riskSummary: z.string().trim().min(3).max(400),
});

const TransferToolArgs = z.object({
  recipientAddress: z.string().trim(),
  lamports: z.number().finite().nonnegative(),
  explanation: z.string().trim().min(5).max(600),
  riskSummary: z.string().trim().min(3).max(400),
});

const AnchorToolArgs = z.object({
  instructionType: z.enum([
    'solagent:register_agent',
    'solagent:configure_permissions',
    'solagent:create_proposal',
  ]),
  explanation: z.string().trim().min(5).max(600),
  riskSummary: z.string().trim().min(3).max(400),
});

const OutOfScopeToolArgs = z.object({
  requestedProgram: z.string().trim().default(SOLANA_TOKEN_PROGRAM_ID),
  requestedInstruction: z.string().trim().min(2).max(40),
  estimatedLamports: z.number().finite().nonnegative().default(0),
  explanation: z.string().trim().min(5).max(600),
  riskSummary: z.string().trim().min(3).max(400),
});

/**
 * Converts a validated LLM tool call into a canonical SOLAGENT StructuredActionPlan.
 */
export function mapToolCallToActionPlan(
  toolName: string,
  rawArgs: unknown,
  providerUsed: string,
  solagentProgramId: string = DEFAULT_SOLAGENT_PROGRAM_ID
): StructuredActionPlan {
  switch (toolName) {
    case 'propose_memo_attestation': {
      const args = MemoToolArgs.parse(rawArgs);
      return {
        targetProgram: SOLANA_MEMO_PROGRAM_ID,
        instructionType: 'memo:record',
        lamports: 0,
        recipientAddress: null,
        memoText: args.memoText,
        explanation: args.explanation,
        riskSummary: args.riskSummary,
        aiConfidence: 0.94,
        providerUsed,
        outOfScopeDetected: false,
        parameters: { memoText: args.memoText },
      };
    }

    case 'propose_sol_transfer': {
      const args = TransferToolArgs.parse(rawArgs);
      const validRecipient = isValidSolanaPublicKey(args.recipientAddress);
      return {
        targetProgram: SOLANA_SYSTEM_PROGRAM_ID,
        instructionType: 'system:transfer',
        lamports: Math.round(args.lamports),
        recipientAddress: args.recipientAddress,
        memoText: null,
        explanation: args.explanation,
        riskSummary: validRecipient
          ? args.riskSummary
          : `${args.riskSummary} Invalid recipient public key detected.`,
        aiConfidence: validRecipient ? 0.91 : 0.4,
        providerUsed,
        outOfScopeDetected: !validRecipient,
        parameters: {
          recipientAddress: args.recipientAddress,
          lamports: Math.round(args.lamports),
        },
      };
    }

    case 'propose_anchor_registry_action': {
      const args = AnchorToolArgs.parse(rawArgs);
      return {
        targetProgram: solagentProgramId,
        instructionType: args.instructionType,
        lamports: 0,
        recipientAddress: null,
        memoText: null,
        explanation: args.explanation,
        riskSummary: args.riskSummary,
        aiConfidence: 0.9,
        providerUsed,
        outOfScopeDetected: false,
        parameters: { anchorInstruction: args.instructionType },
      };
    }

    case 'flag_out_of_scope_request': {
      const args = OutOfScopeToolArgs.parse(rawArgs);
      const safeProgram = isValidSolanaPublicKey(args.requestedProgram)
        ? args.requestedProgram
        : SOLANA_TOKEN_PROGRAM_ID;
      return {
        targetProgram: safeProgram,
        instructionType: args.requestedInstruction,
        lamports: Math.round(args.estimatedLamports),
        recipientAddress: null,
        memoText: null,
        explanation: args.explanation,
        riskSummary: args.riskSummary,
        aiConfidence: 0.95,
        providerUsed,
        outOfScopeDetected: true,
        parameters: {
          requestedProgram: safeProgram,
          requestedInstruction: args.requestedInstruction,
          estimatedLamports: Math.round(args.estimatedLamports),
        },
      };
    }

    default:
      throw new Error(`Unsupported tool call returned by model: ${toolName}`);
  }
}
