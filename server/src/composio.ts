import { Composio } from '@composio/core';
import { OpenAIResponsesProvider } from '@composio/openai';
import { db } from './db.js';
import { env } from './env.js';
import type { Toolkit } from './types.js';

let _composio: Composio | null = null;

export function getComposio(): Composio {
  if (_composio) return _composio;
  const apiKey = env.composioKey || env.openConnectorApiKey;
  if (!apiKey) {
    throw new Error('No integration API key configured (set COMPOSIO_API_KEY or OPENCONNECTOR_API_KEY in .env)');
  }
  const opts: any = { apiKey, provider: new OpenAIResponsesProvider() };
  // OpenConnector is drop-in compatible with the Composio SDK: point baseURL at your host.
  if (env.openConnectorUrl) {
    opts.baseURL = env.openConnectorUrl;
  }
  _composio = new Composio(opts);
  return _composio;
}

const COMPOSIO_REST = 'https://backend.composio.dev/api/v3.1';
async function rest<T = any>(path: string): Promise<T> {
  const base = env.openConnectorUrl ?? COMPOSIO_REST;
  const apiKey = env.composioKey || env.openConnectorApiKey;
  const res = await fetch(`${base}${path}`, { headers: { 'x-api-key': apiKey } });
  if (!res.ok) throw new Error(`Composio ${path}: ${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

// ---------- catalog (user-independent, cached) ----------

type CatalogItem = Omit<Toolkit, 'connected'>;
let catalogCache: { at: number; items: CatalogItem[] } | null = null;

export async function catalog(): Promise<CatalogItem[]> {
  if (!env.composioKey) return [];
  if (catalogCache && Date.now() - catalogCache.at < 3600_000) return catalogCache.items;
  try {
    const items: CatalogItem[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 3; page++) {
      const r = await rest<any>(`/toolkits?sort_by=usage&limit=500${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
      for (const t of r.items ?? []) {
        items.push({
          slug: t.slug,
          name: t.name,
          logo: t.meta?.logo,
          description: t.meta?.description,
          categories: (t.meta?.categories ?? []).map((c: any) => c.name ?? c.id),
          managedAuth: (t.composio_managed_auth_schemes ?? []).length > 0,
          noAuth: !!t.no_auth,
        });
      }
      cursor = r.next_cursor;
      if (!cursor) break;
    }
    catalogCache = { at: Date.now(), items };
    return items;
  } catch (e) {
    console.warn('[composio] catalog unavailable', (e as Error).message);
    return [];
  }
}

export async function toolkitInfo(slug: string): Promise<CatalogItem | undefined> {
  if (!env.composioKey) return undefined;
  return (await catalog()).find((t) => t.slug === slug);
}

// ---------- per-user connections ----------

export async function connectedToolkits(userId: string): Promise<Set<string>> {
  if (!env.composioKey) return new Set();
  try {
    const r = await getComposio().connectedAccounts.list({ userIds: [userId], statuses: ['ACTIVE'] } as any);
    const items: any[] = (r as any).items ?? [];
    return new Set(items.map((i) => i.toolkit?.slug ?? i.toolkitSlug).filter(Boolean));
  } catch (e) {
    console.warn('[composio] connectedToolkits unavailable', (e as Error).message);
    return new Set();
  }
}

export async function connectionsDetail(userId: string) {
  if (!env.composioKey) return [];
  try {
    const r = await getComposio().connectedAccounts.list({ userIds: [userId] } as any);
    return ((r as any).items ?? []).map((i: any) => ({ id: i.id, toolkit: i.toolkit?.slug ?? i.toolkitSlug, status: i.status }));
  } catch (e) {
    console.warn('[composio] connectionsDetail unavailable', (e as Error).message);
    return [];
  }
}

export async function disconnect(userId: string, toolkit: string) {
  if (!env.composioKey) return;
  try {
    for (const c of await connectionsDetail(userId)) {
      if (c.toolkit === toolkit) await getComposio().connectedAccounts.delete(c.id);
    }
  } catch { /* ignore */ }
  sessionCache.delete(userId);
}

// ---------- sessions (tool router) ----------

const sessionCache = new Map<string, any>();

export async function sessionFor(userId: string): Promise<any> {
  if (!env.composioKey) return null;
  const cached = sessionCache.get(userId);
  if (cached) return cached;
  const row = db.prepare('SELECT session_id FROM composio_sessions WHERE user_id=?').get(userId) as any;
  let session: any;
  if (row) {
    try { session = await getComposio().use(row.session_id); } catch { session = null; }
  }
  if (!session) {
    try {
      session = await getComposio().create(userId, { manageConnections: false } as any);
      db.prepare('INSERT OR REPLACE INTO composio_sessions(user_id, session_id) VALUES (?,?)').run(userId, session.sessionId);
    } catch (e) {
      console.warn('[composio] session creation unavailable', (e as Error).message);
      return null;
    }
  }
  sessionCache.set(userId, session);
  return session;
}

/** Start a connect flow; returns the hosted Connect Link URL. */
export async function startConnect(userId: string, toolkit: string, callbackUrl: string): Promise<{ redirectUrl: string; connectedAccountId?: string }> {
  if (!env.composioKey) throw new Error('Composio not configured');
  const session = await sessionFor(userId);
  if (!session) throw new Error('Composio session unavailable');
  const req = await session.authorize(toolkit, { callbackUrl });
  return { redirectUrl: req.redirectUrl, connectedAccountId: req.id };
}

/** OpenAI-Responses-format function tools for this user's Composio session (meta tools). */
export async function composioTools(userId: string): Promise<any[]> {
  try {
    const session = await sessionFor(userId);
    if (!session) return [];
    const tools = await session.tools();
    return Array.isArray(tools) ? tools : [];
  } catch (e) {
    console.warn('[composio] tools unavailable', (e as Error).message);
    return [];
  }
}

export async function executeComposio(userId: string, name: string, args: Record<string, unknown>) {
  const session = await sessionFor(userId);
  if (!session) return { error: 'Composio session unavailable' };
  const r = await session.execute(name, args);
  return r as { data?: unknown; error?: unknown; resultType?: string; logId?: string };
}

/** Which inner tool slugs a Composio meta-tool call would run (for approval checks). */
export function innerToolSlugs(name: string, args: any): string[] {
  if (name === 'COMPOSIO_MULTI_EXECUTE_TOOL') {
    const list = args?.tools ?? args?.tool_calls ?? args?.actions ?? [];
    return (Array.isArray(list) ? list : []).map((t: any) => String(t.tool_slug ?? t.slug ?? t.name ?? t.tool ?? '')).filter(Boolean);
  }
  if (name.startsWith('COMPOSIO_')) return [];
  return [name];
}

const READ_RE = /_(GET|LIST|SEARCH|FETCH|FIND|READ|RETRIEVE|QUERY|LOOKUP|CHECK|DESCRIBE|VIEW|COUNT)(_|$)/;
export const isReadOnlySlug = (slug: string) => READ_RE.test(slug.toUpperCase());

// ---------- sign-in via Composio-managed Google (Gmail) connection ----------

export async function startGoogleLogin(provisionalUserId: string, callbackUrl: string) {
  if (!env.composioKey) throw new Error('Composio not configured');
  const session = await getComposio().create(provisionalUserId, { manageConnections: false } as any);
  const req = await (session as any).authorize('gmail', { callbackUrl });
  return { redirectUrl: req.redirectUrl as string, connectedAccountId: req.id as string | undefined };
}

export async function googleProfile(connectedAccountId: string): Promise<{ email: string; name?: string }> {
  if (!env.composioKey) throw new Error('Composio not configured');
  const r: any = await getComposio().tools.proxyExecute({
    endpoint: 'https://gmail.googleapis.com/gmail/v1/users/me/profile',
    method: 'GET',
    connectedAccountId,
  } as any);
  const data = r?.data ?? r;
  const email = data?.emailAddress ?? data?.email;
  if (!email) throw new Error(`Could not read Google profile: ${JSON.stringify(r).slice(0, 300)}`);
  return { email, name: undefined };
}

export async function deleteConnection(id: string) {
  if (!env.composioKey) return;
  try { await getComposio().connectedAccounts.delete(id); } catch { /* ignore */ }
}
