function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env ${name}`);
  return v;
}

export const env = {
  port: Number(process.env.PORT ?? 8787),
  appUrl: process.env.APP_URL ?? 'http://localhost:5173',
  /** Public URL of this server, used for OAuth callbacks. */
  serverUrl: process.env.SERVER_URL ?? `http://localhost:${process.env.PORT ?? 8787}`,
  sessionSecret: req('SESSION_SECRET'),
  devLogin: process.env.DEV_LOGIN === '1',
  dbPath: process.env.DB_PATH ?? new URL('../../data/grokbot.db', import.meta.url).pathname,

  // ---------- Local LLM (ctransformers / llama.cpp-compatible) ----------
  llmProvider: process.env.LLM_PROVIDER ?? 'ctransformers',
  localModelPath: process.env.LOCAL_MODEL_PATH ?? '',
  llmBaseUrl: process.env.LLM_BASE_URL ?? '',
  llmModel: process.env.LLM_MODEL ?? 'llama-3.2',
  llmTemperature: Number(process.env.LLM_TEMPERATURE ?? 0.3),
  llmMaxTokens: Number(process.env.LLM_MAX_TOKENS ?? 4096),
  llmContextWindow: Number(process.env.LLM_CONTEXT_WINDOW ?? 8192),

  // ---------- Optional external services ----------
  /** xAI API key — only needed if you want Grok; local LLM is used otherwise. */
  xaiKey: process.env.XAI_API_KEY ?? '',
  xaiModel: process.env.XAI_MODEL ?? 'grok-4.7',
  /** OpenConnector (self-hosted Composio replacement) app integrations — optional. */
  openConnectorUrl: process.env.OPENCONNECTOR_URL ?? '',
  openConnectorApiKey: process.env.OPENCONNECTOR_API_KEY ?? '',
  /** Composio (free tier) app integrations — optional. Kept for backward compat. */
  composioKey: process.env.COMPOSIO_API_KEY ?? '',

  // ---------- Orca: local computer use (replaces Orgo) ----------
  /** Chrome DevTools Protocol port; connect to the user's existing Chrome. */
  chromeDebugPort: Number(process.env.ORCA_CDP_PORT ?? process.env.CHROME_DEBUG_PORT ?? 9222),
  playwrightTimeout: Number(process.env.PLAYWRIGHT_DEFAULT_TIMEOUT ?? 30000),
};
