/**
 * LLM Bridge — Local-first LLM abstraction.
 *
 * Supports two backends:
 * 1. A local inference server (ollama / llama.cpp / OpenAI-compatible) via LLM_BASE_URL
 * 2. A development stub when no backend is configured
 *
 * Configuration via .env:
 * - LLM_PROVIDER=ctransformers   (kept for compatibility; no Node binding exists)
 * - LOCAL_MODEL_PATH           (GGUF path; used only if a local loader is wired in)
 * - LLM_BASE_URL               (http://localhost:11434 for ollama, etc.)
 * - LLM_MODEL                  (model name sent to the inference server)
 * - LLM_TEMPERATURE / LLM_MAX_TOKENS / LLM_CONTEXT_WINDOW
 */

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
}

export interface LLMResponse {
  text: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

import { env } from './env.js';

export interface LLMConfig {
  model: string;
  temperature: number;
  maxTokens: number;
  contextWindow?: number;
}

/** Estimate token count crudely (4 chars ≈ 1 token) when the backend doesn't report usage. */
function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

/** Call an ollama-compatible /api/chat endpoint. */
async function callOllama(baseUrl: string, config: LLMConfig, messages: LLMMessage[]): Promise<LLMResponse | null> {
  const url = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) + '/api/chat' : baseUrl + '/api/chat';
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: config.model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      stream: false,
      options: { temperature: config.temperature, num_predict: config.maxTokens },
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as any;
  const text = data?.message?.content ?? data?.content ?? '';
  return {
    text,
    usage: {
      promptTokens: data?.prompt_eval_count ?? estimateTokens(messages.map((m) => m.content).join('\n')),
      completionTokens: data?.eval_count ?? estimateTokens(text),
      totalTokens: 0,
    },
  };
}

/** Call an OpenAI-compatible /v1/chat/completions endpoint. */
async function callOpenAICompat(baseUrl: string, config: LLMConfig, messages: LLMMessage[]): Promise<LLMResponse | null> {
  const url = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) + '/v1/chat/completions' : baseUrl + '/v1/chat/completions';
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: config.model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      temperature: config.temperature,
      max_tokens: config.maxTokens,
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as any;
  const text = data?.choices?.[0]?.message?.content ?? '';
  return {
    text,
    usage: {
      promptTokens: data?.usage?.prompt_tokens ?? estimateTokens(messages.map((m) => m.content).join('\n')),
      completionTokens: data?.usage?.completion_tokens ?? estimateTokens(text),
      totalTokens: data?.usage?.total_tokens ?? 0,
    },
  };
}

/**
 * Send a chat completion request to the local LLM and get a text response.
 * Falls back to a deterministic stub when no inference backend is reachable.
 */
export async function chat(
  messages: LLMMessage[],
  config: LLMConfig
): Promise<LLMResponse> {
  // ── 1. Local inference server (ollama / llama.cpp / OpenAI-compatible) ────
  if (config.contextWindow && config.contextWindow > 0) {
    // no-op; contextWindow is advisory for local backends
  }
  if (env.llmBaseUrl) {
    const ollama = await callOllama(env.llmBaseUrl, config, messages).catch(() => null);
    if (ollama) return ollama;
    const compat = await callOpenAICompat(env.llmBaseUrl, config, messages).catch(() => null);
    if (compat) return compat;
    // Backend unreachable → fall through to stub so the app keeps working.
  }

  // ── 2. Stub response (development / no model configured) ──────────────────
  const lastUserMsg = messages.filter((m) => m.role === 'user').at(-1)?.content ?? '';
  const mockReply = `
[LLM Bridge] Received your message: "${lastUserMsg.slice(0, 60)}${lastUserMsg.length > 60 ? '…' : ''}"

I'm running in stub mode. To enable real local LLM inference, start an inference server
(ollama, llama.cpp server, etc.) and point LLM_BASE_URL at it in .env, e.g.

  LLM_BASE_URL=http://localhost:11434
  LLM_MODEL=llama-3.2

Current model config: model=${config.model}, temperature=${config.temperature}, maxTokens=${config.maxTokens}.

The four bot personalities (Oracle, Forge, Orbit, Lumin) have specialized skills that
can be dispatched via the agent loop when the model emits a JSON tool call:

  {"type": "skill_name", ...parameters}

Your system prompt hint was: "${config.temperature} temp, ${config.maxTokens} max tokens."
  `.trim();

  return {
    text: mockReply,
    usage: {
      promptTokens: estimateTokens(lastUserMsg),
      completionTokens: estimateTokens(mockReply),
      totalTokens: estimateTokens(lastUserMsg + mockReply),
    },
  };
}

/** Build the full message list injecting the bot‑specific system prompt. */
export function buildMessages(
  systemPrompt: string,
  conversationHistory: LLMMessage[],
  userMessage: string
): LLMMessage[] {
  return [
    { role: 'system', content: systemPrompt },
    ...conversationHistory,
    { role: 'user', content: userMessage },
  ];
}

export default { chat, buildMessages };
