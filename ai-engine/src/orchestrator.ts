import { PermissionCheckResult, StructuredActionPlan } from '@solagent/shared';
import { evaluatePermissions } from './permissionEngine.js';
import { GeminiProvider } from './providers/gemini.js';
import { HeuristicProvider } from './providers/heuristic.js';
import { OpenAIProvider } from './providers/openai.js';
import { LLMProvider, OrchestrationInput } from './providers/types.js';

export interface AIConfig {
  providerPreference: 'auto' | 'gemini' | 'openai' | 'heuristic';
  geminiApiKey?: string;
  geminiModel?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiModel?: string;
}

export interface OrchestrationResult {
  plan: StructuredActionPlan;
  permissionChecks: PermissionCheckResult;
}

export class AgentOrchestrator {
  private readonly provider: LLMProvider;

  constructor(private readonly config: AIConfig) {
    this.provider = this.resolveProvider(config);
  }

  private resolveProvider(config: AIConfig): LLMProvider {
    if (config.providerPreference === 'gemini') {
      if (config.geminiApiKey) {
        return new GeminiProvider(config.geminiApiKey, config.geminiModel || 'gemini-2.5-flash');
      }
      return new HeuristicProvider();
    }

    if (config.providerPreference === 'openai') {
      if (config.openaiApiKey) {
        return new OpenAIProvider(
          config.openaiApiKey,
          config.openaiModel || 'gpt-4o-mini',
          config.openaiBaseUrl || 'https://api.openai.com/v1'
        );
      }
      return new HeuristicProvider();
    }

    if (config.providerPreference === 'heuristic') {
      return new HeuristicProvider();
    }

    // 'auto' mode: prefer Gemini if key is set, else OpenAI if key is set, else deterministic heuristic parser
    if (config.geminiApiKey) {
      return new GeminiProvider(config.geminiApiKey, config.geminiModel || 'gemini-2.5-flash');
    }
    if (config.openaiApiKey) {
      return new OpenAIProvider(
        config.openaiApiKey,
        config.openaiModel || 'gpt-4o-mini',
        config.openaiBaseUrl || 'https://api.openai.com/v1'
      );
    }
    return new HeuristicProvider();
  }

  getDiagnostics(): {
    aiConfigured: boolean;
    activeAiProvider: 'gemini' | 'openai' | 'heuristic';
    activeAiModel: string;
  } {
    return {
      aiConfigured: this.provider.id !== 'heuristic',
      activeAiProvider: this.provider.id,
      activeAiModel: this.provider.model,
    };
  }

  async interpretAndValidateTask(input: OrchestrationInput): Promise<OrchestrationResult> {
    const plan = await this.provider.planAction(input);
    const permissionChecks = evaluatePermissions(input.agent, input.permissions, plan);
    return { plan, permissionChecks };
  }
}
