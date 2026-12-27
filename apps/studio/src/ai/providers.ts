// Calls the model the user chose with their own key, straight from the browser.
// Claude goes through the official Anthropic SDK; NVIDIA NIM, OpenAI-compatible endpoints and
// a local Ollama use the OpenAI chat-completions shape over fetch.
import Anthropic from '@anthropic-ai/sdk';
import { nimBaseUrl, type ProviderSettings } from '../lib/settings';

export interface ModelCall {
  system: string;
  user: string;
  schema: Record<string, unknown>;
  signal?: AbortSignal;
}

export interface ModelResult {
  json: unknown;
  provider: string;
  model: string;
}

export function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(t);
  } catch {
    const start = t.indexOf('{');
    const end = t.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
    throw new Error('The model did not return JSON.');
  }
}

async function callClaude(s: ProviderSettings, c: ModelCall): Promise<ModelResult> {
  const client = new Anthropic({ apiKey: s.anthropicKey, dangerouslyAllowBrowser: true });
  const model = s.anthropicModel || 'claude-opus-5-5';
  const msg = await client.beta.messages.create(
    {
      model,
      max_tokens: 16000,
      system: c.system,
      messages: [{ role: 'user', content: c.user }],
      output_config: { format: { type: 'json_schema', schema: c.schema }, effort: 'medium' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    },
    { signal: c.signal },
  );
  if (msg.stop_reason === 'refusal') throw new Error('Claude declined this request. Try rewording the prompt.');
  if (msg.stop_reason === 'max_tokens') throw new Error('The answer was cut off. Ask for a smaller scene.');
  const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  return { json: extractJson(text), provider: 'Claude', model: msg.model ?? model };
}

async function callOpenAiCompatible(
  label: string,
  baseUrl: string,
  key: string,
  model: string,
  c: ModelCall,
  structured: boolean,
): Promise<ModelResult> {
  const body: Record<string, unknown> = {
    model,
    temperature: 0.4,
    messages: [
      { role: 'system', content: `${c.system}\n\nJSON schema:\n${JSON.stringify(c.schema)}` },
      { role: 'user', content: c.user },
    ],
    response_format: structured ? { type: 'json_schema', json_schema: { name: 'spec', schema: c.schema, strict: true } } : { type: 'json_object' },
  };
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;
  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, { method: 'POST', headers, body: JSON.stringify(body), signal: c.signal });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    if (structured && res.status === 400) return callOpenAiCompatible(label, baseUrl, key, model, c, false);
    throw new Error(`${label} returned ${res.status}: ${detail}`);
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[]; model?: string };
  const text = data.choices?.[0]?.message?.content ?? '';
  return { json: extractJson(text), provider: label, model: data.model ?? model };
}

export async function callModel(s: ProviderSettings, c: ModelCall): Promise<ModelResult> {
  switch (s.provider) {
    case 'anthropic':
      if (!s.anthropicKey) throw new Error('Add your Anthropic API key in Settings.');
      return callClaude(s, c);
    case 'nvidia':
      if (!s.nvidiaKey) throw new Error('Add your NVIDIA API key (build.nvidia.com) in Settings.');
      return callOpenAiCompatible('NVIDIA NIM', nimBaseUrl(s), s.nvidiaKey, s.nvidiaModel, c, false);
    case 'openai':
      if (!s.openaiKey) throw new Error('Add an API key for your OpenAI-compatible endpoint in Settings.');
      return callOpenAiCompatible('OpenAI-compatible', s.openaiBaseUrl, s.openaiKey, s.openaiModel, c, true);
    case 'ollama':
      return callOpenAiCompatible('Ollama', s.ollamaBaseUrl, '', s.ollamaModel, c, false);
    default:
      throw new Error('offline');
  }
}

/** Cheap connectivity check used by the Settings dialog's "Test" button. */
export async function testProvider(s: ProviderSettings): Promise<string> {
  const r = await callModel(s, {
    system: 'Reply with JSON only.',
    user: 'Return {"ok": true}.',
    schema: { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'boolean' } } },
  });
  return `${r.provider} answered (${r.model}).`;
}
