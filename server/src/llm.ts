/**
 * LLM Bridge — Abstracts the local/Large language model.
 * 
 * Currently configured to use a local ctransformers-compatible model,
 * but the interface is pluggable. Replace the `chat()` implementation
 * with your preferred backend (mlc-chat, llama-cpp, OpenAI, etc.).
 * 
 * The `systemPrompt` parameter lets each bot have a different personality.
 */

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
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

export interface LLMConfig {
  model: string;
  temperature: number;
  maxTokens: number;
  // Additional backend‑specific fields can be added here.
  /** e.g. {"host": "http://localhost:8080", "endpoint": "/v1/chat"} for a local server */
  backend?: string;
}

/**
 * Send a chat completion request to the LLM and get a text response.
 * 
 * @param messages   Array of message objects [{role, content}, ...]
 * @param config     Model configuration (temperature, maxTokens, etc.)
 * @returns          The model's textual response
 */
export async function chat(
  messages: LLMMessage[],
  config: LLMConfig
): Promise<LLMResponse> {
  // ── Default: simple local stub (replace with real model) ──────────────
  // --------------------------------------------------------------------
  // TODO: Implement actual model inference.
  // Options in order of preference:
  //   1. ctransformers: spawn('ctransformers', [...])  (GGUF models)
  //   2. mlc-chat: fetch from a WebGPU‑served Llama binary
  //   3. Local HTTP server: e.g. ollama, vLLM, ooba-booji at http://localhost:PORT
  //   4. OpenAI/Azure/OpenAI‑compatible API
  // --------------------------------------------------------------------

  // --- Mock response for development / early testing -------------------
  const lastUserMsg = messages
    .filter((m) => m.role === 'user')
    .at(-1)?.content ?? '';

  // A tiny, deterministic but varied reply so the rest of the stack works:
  const mockReply = `
    [LLM Bridge] Received your message: "${lastUserMsg.slice(0, 60)}${lastUserMsg.length > 60 ? '…' : ''}"

    I'm currently running in mock mode. Replace the `chat()` implementation in
    server/src/llm.ts with your preferred local LLM backend (ctransformers,
    mlc-chat, Ollama, etc.) to enable real model inference.

    Your system prompt hint was: "${config.temperature?.toString() ?? '—'} temp, ${
  config.maxTokens ?? '—'
} max tokens."
  `.trim();

  return {
    text: mockReply,
    usage: {
      promptTokens: lastUserMsg.length,
      completionTokens: mockReply.length,
      totalTokens: lastUserMsg.length + mockReply.length,
    },
  };
  // ---------------------------------------------------------------}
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