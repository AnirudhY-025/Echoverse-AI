import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

export interface AgentDefinition {
  name: string;
  instructions: string;
  tools?: unknown[];
}

@Injectable()
export class OpenAiAgentRuntimeService {
  private readonly logger = new Logger(OpenAiAgentRuntimeService.name);
  private readonly client: OpenAI;
  private readonly models: Record<string, string>;
  private readonly provider: string;

  constructor(private readonly config: ConfigService) {
    this.provider = (process.env.LLM_PROVIDER ?? 'openrouter').toLowerCase();

    let apiKey = '';
    let baseURL = '';
    let ultraModel = '';
    let superModel = '';
    let nanoModel = '';
    let liteModel = '';

    if (this.provider === 'gemini') {
      apiKey = process.env.GEMINI_API_KEY ?? '';
      baseURL = 'https://generativelanguage.googleapis.com/v1beta/openai/';
      const geminiModel = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';
      ultraModel = geminiModel;
      superModel = geminiModel;
      nanoModel = geminiModel;
      liteModel = geminiModel;
      this.logger.log(`Gemini provider activated (${geminiModel}).`);
    } else if (this.provider === 'nvidia') {
      apiKey = process.env.NVIDIA_API_KEY ?? '';
      baseURL = 'https://integrate.api.nvidia.com/v1';
      ultraModel = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
      superModel = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
      nanoModel = 'nvidia/nemotron-3.5-lightning-30b-a3b';
      liteModel = 'nvidia/nemotron-3.5-lightning-30b-a3b';
      this.logger.log('Nvidia Build NIM provider activated.');
    } else {
      apiKey = process.env.OPENROUTER_API_KEY ?? '';
      baseURL = 'https://openrouter.ai/api/v1';
      ultraModel = 'google/gemma-4-31b-it:free';
      superModel = 'google/gemma-4-31b-it:free';
      nanoModel = 'google/gemma-4-26b-a4b-it:free';
      liteModel = 'google/gemma-4-26b-a4b-it:free';
      this.logger.log('OpenRouter provider activated.');
    }

    this.client = new OpenAI({
      apiKey,
      baseURL,
      defaultHeaders: {
        'HTTP-Referer': 'http://localhost:3000',
        'X-Title': 'EchoVerse',
      },
    });

    this.models = {
      ultra: ultraModel,
      super: superModel,
      nano: nanoModel,
      lite: liteModel,
    };
  }

  getModel(tier: 'ultra' | 'super' | 'nano' | 'lite'): string {
    return this.models[tier] ?? this.models.lite;
  }

  async runAgent(def: AgentDefinition, input: string, model?: string): Promise<string> {
    const usedModel = model ?? this.models.ultra;
    this.logger.log(`[${def.name}] Calling model: ${usedModel}`);
    try {
      const result = await this.client.chat.completions.create({
        model: usedModel,
        max_tokens: 8192,
        messages: [
          { role: 'system', content: def.instructions },
          { role: 'user', content: input },
        ],
      });
      const content = result.choices?.[0]?.message?.content ?? '';
      this.logger.log(`[${def.name}] Response length: ${content.length}`);
      if (!content) {
        this.logger.error(`[${def.name}] Empty response. Full result: ${JSON.stringify(result).slice(0, 500)}`);
      }
      return content;
    } catch (err) {
      this.logger.error(`[${def.name}] LLM error: ${err.message}`);
      throw err;
    }
  }

  async runAgentJson<T>(def: AgentDefinition, input: string, model?: string): Promise<T> {
    const jsonInstructions = `${def.instructions}\n\nRespond with ONLY valid JSON. No markdown fences, no preamble, no explanation. Output must parse as JSON.`;
    const primaryModel = model ?? this.models.ultra;

    for (let attempt = 1; attempt <= 3; attempt++) {
      const usedModel = attempt === 1 ? primaryModel : this.models.lite;
      this.logger.log(`[${def.name}] JSON attempt ${attempt}/3 — model: ${usedModel}`);

      try {
        const request: OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming = {
          model: usedModel,
          max_tokens: 8192,
          messages: [
            { role: 'system', content: jsonInstructions },
            { role: 'user', content: input },
          ],
          ...(this.provider === 'gemini' ? { response_format: { type: 'json_object' } } : {}),
        };
        const result = await this.client.chat.completions.create(request);
        const content = result.choices?.[0]?.message?.content ?? '';
        if (!content) {
          this.logger.warn(`[${def.name}] Empty response on attempt ${attempt}`);
          continue;
        }
        const cleaned = content
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '');
        const start = cleaned.indexOf('{');
        const end = cleaned.lastIndexOf('}');
        const jsonText = start !== -1 && end > start ? cleaned.slice(start, end + 1) : cleaned;
        return JSON.parse(jsonText) as T;
      } catch (err) {
        this.logger.error(`[${def.name}] JSON attempt ${attempt} failed: ${err.message}`);
      }
    }
    throw new Error(`[${def.name}] Failed to get valid JSON after 3 attempts`);
  }
}