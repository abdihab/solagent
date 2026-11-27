import { StructuredActionPlan } from '@solagent/shared';
import { SOLANA_ACTION_TOOLS, mapToolCallToActionPlan } from '../tools/solanaTools.js';
import { AIProviderError, LLMProvider, OrchestrationInput, buildSystemInstruction } from './types.js';

interface GeminiPart {
  functionCall?: {
    name: string;
    args: Record<string, unknown>;
  };
  text?: string;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
  }>;
  error?: {
    code?: number;
    message?: string;
  };
}

export class GeminiProvider implements LLMProvider {
  readonly id = 'gemini' as const;

  constructor(
    private readonly apiKey: string,
    public readonly model: string = 'gemini-2.5-flash'
  ) {}

  async planAction(input: OrchestrationInput): Promise<StructuredActionPlan> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.model
    )}:generateContent`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildSystemInstruction(input) }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: `User Task: ${input.taskPrompt}` }],
          },
        ],
        tools: [
          {
            functionDeclarations: SOLANA_ACTION_TOOLS.map((tool) => ({
              name: tool.name,
              description: tool.description,
              parameters: tool.parameters,
            })),
          },
        ],
        toolConfig: {
          functionCallingConfig: {
            mode: 'ANY',
          },
        },
        generationConfig: {
          temperature: 0.1,
        },
      }),
    });

    const data = (await response.json()) as GeminiResponse;
    if (!response.ok || data.error) {
      throw new AIProviderError(
        data.error?.message || `Gemini API returned HTTP ${response.status}`,
        'gemini',
        response.status
      );
    }

    const parts = data.candidates?.[0]?.content?.parts || [];
    const callPart = parts.find((part) => part.functionCall);
    if (!callPart?.functionCall) {
      throw new AIProviderError('Gemini did not return a structured tool call.', 'gemini');
    }

    return mapToolCallToActionPlan(
      callPart.functionCall.name,
      callPart.functionCall.args,
      `gemini:${this.model}`,
      input.solagentProgramId
    );
  }
}
