import { StructuredActionPlan } from '@solagent/shared';
import { SOLANA_ACTION_TOOLS, mapToolCallToActionPlan } from '../tools/solanaTools.js';
import { AIProviderError, LLMProvider, OrchestrationInput, buildSystemInstruction } from './types.js';

interface OpenAIResponse {
  choices?: Array<{
    message?: {
      tool_calls?: Array<{
        function?: {
          name: string;
          arguments: string;
        };
      }>;
    };
  }>;
  error?: {
    message?: string;
  };
}

export class OpenAIProvider implements LLMProvider {
  readonly id = 'openai' as const;

  constructor(
    private readonly apiKey: string,
    public readonly model: string = 'gpt-4o-mini',
    private readonly baseUrl: string = 'https://api.openai.com/v1'
  ) {}

  async planAction(input: OrchestrationInput): Promise<StructuredActionPlan> {
    const cleanBase = this.baseUrl.replace(/\/+$/, '');
    const response = await fetch(`${cleanBase}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.1,
        tool_choice: 'required',
        messages: [
          { role: 'system', content: buildSystemInstruction(input) },
          { role: 'user', content: `User Task: ${input.taskPrompt}` },
        ],
        tools: SOLANA_ACTION_TOOLS.map((tool) => ({
          type: 'function',
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
          },
        })),
      }),
    });

    const data = (await response.json()) as OpenAIResponse;
    if (!response.ok || data.error) {
      throw new AIProviderError(
        data.error?.message || `OpenAI API returned HTTP ${response.status}`,
        'openai',
        response.status
      );
    }

    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0]?.function;
    if (!toolCall) {
      throw new AIProviderError('OpenAI response did not include a tool call.', 'openai');
    }

    let parsedArgs: unknown;
    try {
      parsedArgs = JSON.parse(toolCall.arguments);
    } catch {
      throw new AIProviderError('Failed to parse OpenAI tool arguments JSON.', 'openai');
    }

    return mapToolCallToActionPlan(
      toolCall.name,
      parsedArgs,
      `openai:${this.model}`,
      input.solagentProgramId
    );
  }
}
