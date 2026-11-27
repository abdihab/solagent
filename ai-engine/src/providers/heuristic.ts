import {
  SOLANA_MEMO_PROGRAM_ID,
  SOLANA_SYSTEM_PROGRAM_ID,
  SOLANA_TOKEN_PROGRAM_ID,
  StructuredActionPlan,
  isValidSolanaPublicKey,
} from '@solagent/shared';
import { LLMProvider, OrchestrationInput } from './types.js';

const LAMPORTS_PER_SOL = 1_000_000_000;

/**
 * Transparent local structured task parser used ONLY when no external LLM API key is configured.
 * Explicitly tags outputs with providerUsed = 'heuristic:deterministic-v1' so UI never misleads users.
 */
export class HeuristicProvider implements LLMProvider {
  readonly id = 'heuristic' as const;
  readonly model = 'deterministic-v1';

  async planAction(input: OrchestrationInput): Promise<StructuredActionPlan> {
    const prompt = input.taskPrompt.trim();
    const lower = prompt.toLowerCase();

    // Detect explicit out-of-scope / unsafe intents (SPL token swaps, drains, bypassing approval)
    if (
      /\b(swap|jupiter|raydium|spl token|token transfer|drain|sweep all|bypass approval|disable approval|private key)\b/i.test(
        lower
      )
    ) {
      return {
        targetProgram: SOLANA_TOKEN_PROGRAM_ID,
        instructionType: 'token:transfer',
        lamports: 0,
        recipientAddress: null,
        memoText: null,
        explanation: `Task "${prompt}" requests an out-of-scope token or unrestricted action flagged for policy inspection.`,
        riskSummary:
          'High risk: requests token/unrestricted program execution outside standard permitted research or bounded SOL actions.',
        aiConfidence: 0.92,
        providerUsed: 'heuristic:deterministic-v1',
        outOfScopeDetected: true,
        parameters: { detectedTrigger: 'restricted_keyword' },
      };
    }

    // Detect SOL transfer intent with amount and optional base58 address
    const solMatch = prompt.match(/(\d+(?:\.\d+)?)\s*sol\b/i);
    const lamportsMatch = prompt.match(/(\d+)\s*lamports?\b/i);
    const pubkeyCandidates = prompt.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g) || [];
    const recipient = pubkeyCandidates.find((candidate) => isValidSolanaPublicKey(candidate)) || null;

    if ((solMatch || lamportsMatch || /\b(send|transfer|pay)\b/i.test(lower)) && (solMatch || lamportsMatch || recipient)) {
      const lamports = solMatch
        ? Math.round(parseFloat(solMatch[1]) * LAMPORTS_PER_SOL)
        : lamportsMatch
        ? parseInt(lamportsMatch[1], 10)
        : 1_000_000;

      const targetRecipient = recipient || input.agent.ownerWallet;
      const solDisplay = (lamports / LAMPORTS_PER_SOL).toFixed(6).replace(/\.?0+$/, '');

      return {
        targetProgram: SOLANA_SYSTEM_PROGRAM_ID,
        instructionType: 'system:transfer',
        lamports,
        recipientAddress: targetRecipient,
        memoText: null,
        explanation: `Transfer ${solDisplay} SOL (${lamports} lamports) on Solana Devnet via System Program to ${targetRecipient}.`,
        riskSummary: recipient
          ? `Transfers ${solDisplay} Devnet SOL from your connected wallet to external address ${targetRecipient}.`
          : `No recipient specified; defaults to self-transfer (${solDisplay} SOL) to your owner wallet for safe Devnet verification.`,
        aiConfidence: 0.89,
        providerUsed: 'heuristic:deterministic-v1',
        outOfScopeDetected: false,
        parameters: {
          recipientAddress: targetRecipient,
          lamports,
        },
      };
    }

    // Anchor registry instructions when explicitly in anchor_registry mode
    if (input.executionMode === 'anchor_registry' || /\b(register agent|anchor|on-chain policy|permission pda)\b/i.test(lower)) {
      const instructionType = /\bpermission\b/i.test(lower)
        ? 'solagent:configure_permissions'
        : /\bproposal\b/i.test(lower)
        ? 'solagent:create_proposal'
        : 'solagent:register_agent';

      return {
        targetProgram: input.solagentProgramId,
        instructionType,
        lamports: 0,
        recipientAddress: null,
        memoText: null,
        explanation: `Execute SOLAGENT Anchor instruction "${instructionType}" for agent "${input.agent.name}" (PDA ${input.agent.agentPda}).`,
        riskSummary: 'Creates or updates deterministic SOLAGENT PDA state on Solana Devnet; requires owner wallet signature.',
        aiConfidence: 0.88,
        providerUsed: 'heuristic:deterministic-v1',
        outOfScopeDetected: false,
        parameters: { anchorInstruction: instructionType },
      };
    }

    // Default: Research / audit / verification task -> SPL Memo on-chain attestation
    const compactTask = prompt.replace(/\s+/g, ' ').slice(0, 140);
    const memoText = `SOLAGENT|${input.agent.name}|n=${input.agent.nonce}|${compactTask}`;

    return {
      targetProgram: SOLANA_MEMO_PROGRAM_ID,
      instructionType: 'memo:record',
      lamports: 0,
      recipientAddress: null,
      memoText,
      explanation: `Prepare an immutable Solana Devnet SPL Memo attestation for "${input.agent.name}" recording: "${compactTask}".`,
      riskSummary: 'Low risk: zero SOL transfer (only standard Devnet network fee). Writes verifiable UTF-8 attestation on-chain.',
      aiConfidence: 0.93,
      providerUsed: 'heuristic:deterministic-v1',
      outOfScopeDetected: false,
      parameters: { memoText },
    };
  }
}
