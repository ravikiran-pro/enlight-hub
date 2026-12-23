import type { AiRequest } from '../src/domain/ai.ts';
import { INSTRUCTIONS, SCHEMA, userMessage } from './prompt.ts';

export interface ModelAnswer {
  json: unknown;
  inputTokens: number;
  outputTokens: number;
}

export type Provider = (request: AiRequest) => Promise<ModelAnswer>;

export const MAX_OUTPUT_TOKENS = 1200;

/** OpenAI’s Responses API with a fixed shape for the answer. `store: false` asks OpenAI not to keep it. */
export function openAi(options: { key: string; model: string; fetch?: typeof fetch }): Provider {
  const call = options.fetch ?? fetch;
  return async (request) => {
    const res = await call('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { authorization: `Bearer ${options.key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: options.model,
        store: false,
        instructions: INSTRUCTIONS,
        input: userMessage(request),
        max_output_tokens: MAX_OUTPUT_TOKENS,
        text: { format: { type: 'json_schema', name: 'return_reply', strict: true, schema: SCHEMA } },
      }),
      signal: AbortSignal.timeout(25_000),
    });
    // Never pass the provider’s message on: it can contain part of the key or the question.
    if (!res.ok) throw new Error(`model answered ${res.status}`);
    const data = (await res.json()) as { output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>; usage?: { input_tokens?: number; output_tokens?: number } };
    const text = (data.output ?? []).flatMap((o) => o.content ?? []).filter((c) => c.type === 'output_text').map((c) => c.text ?? '').join('');
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* A refusal or a cut-off answer. checkReply turns this into “answer on the phone”. */
    }
    return { json, inputTokens: data.usage?.input_tokens ?? 0, outputTokens: data.usage?.output_tokens ?? 0 };
  };
}
