import { Agent, PermissionPolicy, StructuredActionPlan } from '@solagent/shared';

export interface OrchestrationInput {
  agent: Agent;
  permissions: PermissionPolicy;
  taskPrompt: string;
  solagentProgramId: string;
  executionMode: 'devnet_native' | 'anchor_registry';
}

export interface LLMProvider {
  readonly id: 'gemini' | 'openai' | 'heuristic';
  readonly model: string;
  planAction(input: OrchestrationInput): Promise<StructuredActionPlan>;
}

export class AIProviderError extends Error {
  constructor(
    message: string,
    public readonly provider: string,
    public readonly statusCode?: number
  ) {
    super(message);
    this.name = 'AIProviderError';
  }
}

export function buildSystemInstruction(input: OrchestrationInput): string {
  const { agent, permissions, solagentProgramId, executionMode } = input;
  return [
    'You are SOLAGENT AI Orchestrator, a security-focused Solana Devnet agent planner.',
    'CRITICAL SECURITY RULES:',
    '- You NEVER authorize or sign transactions. You ONLY propose structured actions for explicit human wallet approval.',
    '- Always inspect the agent permissions below. If the user asks for a program, instruction, or SOL amount outside permissions, call flag_out_of_scope_request.',
    `- Agent Name: ${agent.name}`,
    `- Agent Purpose: ${agent.purpose}`,
    `- Behavior Policy: ${agent.behaviorPrompt}`,
    `- Execution Mode Preference: ${executionMode}`,
    `- SOLAGENT Anchor Program ID: ${solagentProgramId}`,
    `- Allowed Programs: ${permissions.allowedPrograms.join(', ')}`,
    `- Allowed Instructions: ${permissions.allowedInstructions.join(', ')}`,
    `- Max Lamports Per Tx: ${permissions.maxLamportsPerTx}`,
    `- Max Daily Txs: ${permissions.maxDailyTxs} (used: ${permissions.dailyTxCount})`,
    'You MUST invoke exactly one of the provided tool functions.',
  ].join('\n');
}
