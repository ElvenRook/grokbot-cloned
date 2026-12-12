/**
 * Orca — Local computer use (replaces Orgo cloud VMs).
 *
 * Drives the user's existing Chrome instance via the Chrome DevTools Protocol
 * (CHROME_DEBUG_PORT / ORCA_CDP_PORT) using Playwright, and runs shell commands
 * with node:child_process. No cloud VM, no Orgo API key required.
 *
 * Start Chrome first:
 *   google-chrome --remote-debugging-port=9222
 */

import { exec } from 'node:child_process';
import { chromium } from 'playwright';
import { db, now } from './db.js';
import { env } from './env.js';

export interface OrcaComputer {
  id: string | null;
  status: string;
}

/** Stable local computer id (there is one local machine per user). */
const LOCAL_COMPUTER_ID = 'local';

const DEFAULT_SCREEN = 'default';

function cdpUrl(): string {
  return `http://localhost:${env.chromeDebugPort}`;
}

/** Check whether the user's Chrome is reachable over CDP. */
export async function chromeAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`${cdpUrl()}/json/version`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

/** Lazily connect Playwright to the user's Chrome over CDP. */
let browser: any = null;
let browserReady: Promise<any> | null = null;

async function connectBrowser(): Promise<any> {
  if (browser) return browser;
  if (!browserReady) {
    browserReady = chromium
      .connectOverCDP(cdpUrl())
      .then((b: any) => {
        browser = b;
        b.on('disconnected', () => {
          browser = null;
          browserReady = null;
        });
        return b;
      })
      .catch((e: any) => {
        browserReady = null;
        throw e;
      });
  }
  return browserReady;
}

function releaseBrowser() {
  browser = null;
  browserReady = null;
}

/** Pick a target page: reuse the first existing tab, else open a new one. */
async function targetPage(browser: any): Promise<any> {
  const contexts = browser.contexts() ?? [];
  for (const ctx of contexts) {
    const pages = ctx.pages() ?? [];
    if (pages.length) return pages[0];
  }
  if (contexts.length) return await contexts[0].newPage();
  return await browser.newPage();
}

/** Run a shell command on the local machine (same as Orgo `bash`). */
export async function bash(
  command: string,
  timeoutSeconds: number = 120
): Promise<{ success: boolean; output: string; exit_code: number }> {
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      // child_process exec can't be killed cleanly here; still resolve with timeout notice.
      resolve({ success: false, output: 'Command timed out.', exit_code: 124 });
    }, Math.min(Math.max(timeoutSeconds, 1), 290) * 1000);
    exec(command, { maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      clearTimeout(t);
      resolve({
        success: error === null,
        output: (stdout ?? '') + (stderr ?? ''),
        exit_code: error ? (typeof error.code === 'number' ? error.code : 1) : 0,
      });
    });
  });
}

export const orca = {
  // ---------- computer lifecycle (local, DB-backed) ----------

  async ensureComputer(userId: string): Promise<OrcaComputer> {
    const existing = db.prepare('SELECT * FROM computers WHERE user_id=?').get(userId) as any;
    if (existing) {
      db.prepare("UPDATE computers SET status='running', updated_at=? WHERE user_id=?").run(now(), userId);
      return { id: existing.orgo_id ?? LOCAL_COMPUTER_ID, status: 'running' };
    }
    db.prepare(
      "INSERT INTO computers(user_id,orgo_id,status,error,updated_at) VALUES (?,'local','running',NULL,?)"
    ).run(userId, now());
    return { id: LOCAL_COMPUTER_ID, status: 'running' };
  },

  async computerState(userId: string): Promise<OrcaComputer> {
    const row = db.prepare('SELECT * FROM computers WHERE user_id=?').get(userId) as any;
    if (!row) return { id: null, status: 'stopped' };
    return { id: row.orgo_id ?? LOCAL_COMPUTER_ID, status: row.status };
  },

  async refreshComputer(userId: string): Promise<OrcaComputer> {
    const available = await chromeAvailable();
    const row = db.prepare('SELECT * FROM computers WHERE user_id=?').get(userId) as any;
    const status = available ? 'running' : (row?.status ?? 'stopped');
    if (row) {
      db.prepare('UPDATE computers SET status=?, updated_at=? WHERE user_id=?').run(status, now(), userId);
    } else {
      db.prepare(
        "INSERT INTO computers(user_id,orgo_id,status,error,updated_at) VALUES (?,'local',?,NULL,?)"
      ).run(userId, status, now());
    }
    return { id: row?.orgo_id ?? LOCAL_COMPUTER_ID, status };
  },

  async suspendComputer(userId: string): Promise<void> {
    db.prepare(
      "UPDATE computers SET status='suspended', updated_at=? WHERE user_id=? AND status='running'"
    ).run(now(), userId);
    releaseBrowser();
  },

  async screenFor(userId: string, botId: string): Promise<{ computerId: string; screenId: string }> {
    const computer = await this.ensureComputer(userId);
    const scr = db.prepare('SELECT screen_id FROM screens WHERE bot_id=?').get(botId) as any;
    const screenId = scr?.screen_id ?? DEFAULT_SCREEN;
    if (!scr) {
      db.prepare(
        'INSERT OR REPLACE INTO screens(bot_id,user_id,screen_id,last_used_at) VALUES (?,?,?,?)'
      ).run(botId, userId, screenId, now());
    }
    return { computerId: computer.id ?? LOCAL_COMPUTER_ID, screenId };
  },

  // ---------- browser automation (Chrome via CDP / Playwright) ----------

  async screenshot(
    _computerId: string,
    _screenId?: string
  ): Promise<{ image: string; mime_type?: string; width: number; height: number }> {
    const br = await connectBrowser();
    const page = await targetPage(br);
    const file = await page.screenshot({ fullPage: true, type: 'jpeg', quality: 75 });
    const size = page.viewportSize() ?? { width: 1280, height: 800 };
    return { image: file.toString('base64'), mime_type: 'image/jpeg', width: size.width, height: size.height };
  },

  async click(
    _computerId: string,
    _screenId: string | undefined,
    b: { x: number; y: number; button?: string; double?: boolean }
  ): Promise<void> {
    const br = await connectBrowser();
    const page = await targetPage(br);
    if (b.double) await page.dblclick({ x: b.x, y: b.y, button: b.button ?? 'left' });
    else await page.click({ x: b.x, y: b.y, button: b.button ?? 'left' });
  },

  async type(_computerId: string, _screenId: string | undefined, text: string): Promise<void> {
    const br = await connectBrowser();
    const page = await targetPage(br);
    await page.keyboard.type(text, { delay: 0 });
  },

  async key(_computerId: string, _screenId: string | undefined, key: string): Promise<void> {
    const br = await connectBrowser();
    const page = await targetPage(br);
    const keys = key.split('+').map((k) => (k.length === 1 ? k.toLowerCase() : k));
    for (const k of keys) await page.keyboard.down(k);
    for (const k of [...keys].reverse()) await page.keyboard.up(k);
  },

  async scroll(
    _computerId: string,
    _screenId: string | undefined,
    b: { x: number; y: number; direction: 'up' | 'down'; amount: number }
  ): Promise<void> {
    const br = await connectBrowser();
    const page = await targetPage(br);
    await page.mouse.move(b.x, b.y);
    await page.evaluate(({ dy }: { dy: number }) => window.scrollBy(0, dy), { dy: (b.direction === 'up' ? -1 : 1) * (b.amount ?? 3) });
  },

  async drag(
    _computerId: string,
    _screenId: string | undefined,
    b: { start_x: number; start_y: number; end_x: number; end_y: number }
  ): Promise<void> {
    const br = await connectBrowser();
    const page = await targetPage(br);
    await page.mouse.move(b.start_x, b.start_y);
    await page.mouse.down();
    await page.mouse.move(b.end_x, b.end_y);
    await page.mouse.up();
  },

  async bash(command: string, timeoutSeconds: number = 120): Promise<{ success: boolean; output: string; exit_code: number }> {
    return bash(command, timeoutSeconds);
  },
};
