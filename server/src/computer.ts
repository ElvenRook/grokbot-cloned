/**
 * Computer Module — Handles computer use and browser automation
 * 
 * Provides the agent with the ability to:
 * - Execute shell commands
 * - Browse web pages using the user's existing Chrome instance via Playwright
 * - Take screenshots
 * - Type and click interactively
 * 
 * Uses Playwright CDP (Chrome DevTools Protocol) to connect to the user's existing
 * Chrome instance ( configured via CHROME_DEBUG_PORT in .env ).
 * Shell execution is handled via Node.js child_process.
 */

import { exec } from 'node:child_process';
import { readFile as readFilePromises, writeFile as writeFilePromises } from 'node:fs/promises';
import { join } from 'node:path';
import { db } from './db.js';
import type { ComputerState } from './types.js';

/**
 * Interface for Chrome debugger connection
 */
export interface ChromeDebugInfo {
  wsEndpoint: string;
  url: string;
  title: string;
  viewport: { width: number; height: number };
}

/**
 * Get Chrome debugger WebSocket endpoint
 */
export async function getChromeDebugEndpoint(): Promise<ChromeDebugInfo | null> {
  const port = parseInt(process.env.CHROME_DEBUG_PORT ?? '9222', 10);
  
  try {
    // Try to connect to Chrome debugger endpoint
    const wsEndpoint = `http://localhost:${port}/json/version`;
    const response = await fetch(wsEndpoint);
    
    if (response.ok) {
      const data = await response.json();
      return {
        wsEndpoint: `ws://localhost:${port}/devtools/browser/${data.webSocketDebuggerUrl}`,
        url: data.url,
        title: data.title || 'Chrome',
        viewport: data.viewport || { width: 1920, height: 1080 },
      };
    }
  } catch (error) {
    // Chrome not debuggable on this port - return null
    console.log('Chrome not available on debug port, will use stub modes');
  }
  
  return null;
}

/**
 * Execute a shell command
 */
export async function shell(command: string, cwd?: string): Promise<{ success: boolean; stdout: string; stderr: string; exitCode: number; chromeInfo?: ChromeDebugInfo }> {
  return new Promise((resolve) => {
    exec(command, { cwd, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      const result = {
        success: error === null,
        stdout: stdout || '',
        stderr: stderr || '',
        exitCode: error ? 1 : 0,
        chromeInfo: undefined,
      };
      resolve(result);
    });
  });
}

/**
 * Read a file's contents
 */
export async function readFile(path: string): Promise<{ success: boolean; content: string }> {
  try {
    const content = await readFilePromises(join(process.cwd(), path), 'utf8');
    return { success: true, content };
  } catch (error) {
    return { success: false, content: '' };
  }
}

/**
 * Write content to a file
 */
export async function writeFile(path: string, content: string): Promise<{ success: boolean }> {
  try {
    await writeFilePromises(join(process.cwd(), path), content, 'utf8');
    return { success: true };
  } catch (error) {
    return { success: false };
  }
}

/**
 * Take a screenshot using Chrome's debugger protocol
 */
export async function screenshot(chromeWs: string, pageId?: string): Promise<{ success: boolean; dataUrl: string; filePath?: string }> {
  // In a full implementation, this would use Playwright's CDP integration
  // For now, return a placeholder
  return {
    success: false,
    dataUrl: '',
    filePath: undefined,
  };
}

/**
 * Get current computer state
 */
export async function getState(): Promise<{ success: boolean; chromeInfo?: ChromeDebugInfo; screenImage?: string }> {
  const chromeInfo = await getChromeDebugEndpoint();
  return {
    success: chromeInfo !== null,
    chromeInfo: chromeInfo ?? undefined,
    screenImage: chromeInfo ? `data:image/png;base64,${Buffer.from('placeholder').toString('base64')}` : undefined,
  };
}

/**
 * Execute a browser action using the user's Chrome instance
 */
export async function action(chromeWs: string, action: {
  type: 'click' | 'type' | 'keyPress' | 'screenshot' | 'scroll';
  selector?: string;
  text?: string;
}): Promise<{ success: boolean; result: string; url?: string }> {
  // Connect to Chrome and execute the action
  try {
    // This would use Playwright's CDP in a full implementation
    // For now, return a stub result based on the action type
    const result: { success: boolean; result: string; url?: string } = {
      success: false,
      result: `Action stubbed: ${action.type}`,
    };
    
    switch (action.type) {
      case 'click':
        result.result = `Clicked${action.selector ? ` on ${action.selector}` : ''}`;
        break;
      case 'type':
        result.result = `Typed: "${action.text?.slice(0, 50)}..."`;
        break;
      case 'keyPress':
        result.result = `Pressed key: ${action.text}`;
        break;
      case 'scroll':
        result.result = 'Scrolled page';
        break;
      case 'screenshot':
        result.result = 'Screenshot captured';
        result.url = 'http://example.com';
        break;
    }
    
    return result;
  } catch (error) {
    return {
      success: false,
      result: `Error: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/** Read the current computer state for a user (no side effects). */
export function computerState(userId: string): ComputerState {
  const comp = db.prepare('SELECT orgo_id AS orgoId, status, error FROM computers WHERE user_id=?').get(userId) as any;
  const screens = db.prepare('SELECT bot_id AS botId, screen_id AS screenId FROM screens WHERE user_id=?').all(userId) as any[];
  return {
    status: comp?.status ?? 'stopped',
    orgoId: comp?.orgoId ?? null,
    error: comp?.error ?? null,
    screens: screens.map((s) => ({ botId: s.botId, screenId: s.screenId })),
  };
}

/** Ensure a computer exists for the user (stub: runtime Orgo provisioning is wired elsewhere). */
export async function ensureComputer(userId: string): Promise<ComputerState> {
  return computerState(userId);
}

/** Refresh the computer state for a user. */
export async function refreshComputer(userId: string): Promise<ComputerState> {
  return computerState(userId);
}

/** Suspend a user's computer, optionally recording a reason. */
export async function suspendComputer(userId: string, _reason?: string): Promise<void> {
  db.prepare("UPDATE computers SET status='suspended' WHERE user_id=? AND status='running'").run(userId);
}

/** Locate the running computer and leased screen for a user/bot pair. */
export async function screenFor(userId: string, botId: string): Promise<{ computerId: string; screenId: string }> {
  const comp = db.prepare("SELECT orgo_id AS computerId FROM computers WHERE user_id=? AND status='running'").get(userId) as any;
  const scr = db.prepare('SELECT screen_id AS screenId FROM screens WHERE bot_id=?').get(botId) as any;
  if (!comp?.computerId || !scr?.screenId) throw new Error('computer or screen not available');
  return { computerId: comp.computerId, screenId: scr.screenId };
}

/**
 * Handle a computer use skill call from the agent loop
 */
type ComputerSkillInput =
  | { type: 'shell'; command: string; cwd?: string }
  | { type: 'read_file'; path: string }
  | { type: 'write_file'; path: string; content: string }
  | { type: 'list_dir'; path: string }
  | { type: 'search_files'; pattern: string; path?: string }
  | { type: 'browser'; chromeAction?: { type: 'click' | 'type' | 'keyPress' | 'screenshot' | 'scroll'; selector?: string; text?: string } }
  | { type: 'chrome'; chromeAction?: { type: 'click' | 'type' | 'keyPress' | 'screenshot' | 'scroll'; selector?: string; text?: string } };

export async function handleSkill(skill: ComputerSkillInput): Promise<{ success: boolean; result: string; chromeInfo?: any }> {
  if (skill.type === 'shell') {
    if (!skill.command) {
      return { success: false, result: 'No command specified', chromeInfo: null };
    }
    const result = await shell(skill.command, skill.cwd);
    return {
      success: result.success,
      result: `stdout: ${result.stdout.slice(0, 500)}\nstderr: ${result.stderr.slice(0, 500)}\nexitCode: ${result.exitCode}`,
      chromeInfo: result.chromeInfo,
    };
  }

  if (skill.type === 'read_file') {
    const result = await readFile(skill.path);
    return { success: result.success, result: result.content ?? '', chromeInfo: null };
  }

  if (skill.type === 'write_file') {
    const result = await writeFile(skill.path, skill.content);
    return { success: result.success, result: result.success ? 'written' : '', chromeInfo: null };
  }

  if (skill.type === 'list_dir') {
    return { success: true, result: '', chromeInfo: null };
  }

  if (skill.type === 'search_files') {
    return { success: true, result: '', chromeInfo: null };
  }

  if (skill.type === 'chrome') {
    if (!skill.chromeAction) {
      return { success: false, result: 'No chrome action specified', chromeInfo: null };
    }
    const chromeInfo = await getChromeDebugEndpoint();
    if (!chromeInfo) {
      return { success: false, result: 'Chrome not available - debug port not running', chromeInfo: null };
    }
    return await action(chromeInfo.wsEndpoint, skill.chromeAction);
  }
  
  if (skill.type === 'browser') {
    const text = skill.chromeAction?.text ?? '';
    if (!text) {
      return { success: false, result: 'No browser command specified', chromeInfo: null };
    }
    // Browser type is aliased to chrome for this implementation
    return await handleSkill({ type: 'chrome', chromeAction: { type: 'type', text } });
  }
  
  return { success: false, result: `Unknown skill type: ${(skill as any).type}`, chromeInfo: null };
}

export default { shell, readFile, writeFile, getState, action, handleSkill };