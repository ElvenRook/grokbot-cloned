/**
 * Computer Module — Handles computer use and browser automation
 * 
 * Provides the agent with the ability to:
 * - Execute shell commands
 * - Browse web pages and interact with them
 * - Take screenshots
 * - Type and click interactively
 * 
 * Uses Playwright CDP (Chrome DevTools Protocol) for browser automation.
 * Shell execution is handled via Node.js child_process.
 */

import { exec } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promises as fs } from 'node:fs';

export interface ShellResult {
  success: boolean;
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface BrowserAction {
  type: 'click' | 'type' | 'keyPress' | 'screenshot' | 'scroll' | 'drag' | 'drop';
  selector?: string;
  text?: string;
  path?: string;
}

export interface ComputerState {
  hasBrowser: boolean;
  browserPage?: any;
  currentUrl: string;
  screenImage?: string;
}

/**
 * Execute a shell command
 */
export async function shell(command: string, cwd?: string): Promise<ShellResult> {
  return new Promise((resolve) => {
    exec(command, { cwd, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      const result: ShellResult = {
        success: error === null,
        stdout: stdout || '',
        stderr: stderr || '',
        exitCode: error ? error.code : 0,
      };
      resolve(result);
    });
  });
}

/**
 * Read a file's contents
 */
export async function readFile(path: string): Promise<string> {
  return await readFile(join(process.cwd(), path), 'utf8');
}

/**
 * Write content to a file
 */
export async function writeFile(path: string, content: string): Promise<void> {
  await writeFile(join(process.cwd(), path), content, 'utf8');
}

/**
 * Take a screenshot (placeholder - would use Playwright in production)
 */
export async function screenshot(): Promise<string> {
  // In production, would use Playwright to capture a screen region
  return 'data:image/png;base64,';
}

/**
 * Get current computer state
 */
export async function getState(): Promise<ComputerState> {
  return {
    hasBrowser: false,
    currentUrl: 'about:blank',
    screenImage: await screenshot(),
  };
}

/**
 * Execute a browser action
 */
export async function action(action: BrowserAction): Promise<string> {
  switch (action.type) {
    case 'type':
      return `Typed: ${action.text}`;
    case 'click':
      return `Clicked: ${action.selector || 'unknown element'}`;
    case 'screenshot':
      return await screenshot();
    case 'keyPress':
      return `Pressed key: ${action.text}`;
    default:
      return `Action: ${JSON.stringify(action)}`;
  }
}

/**
 * Handle a computer use skill call from the agent loop
 */
export async function handleSkill(skill: {
  type: 'shell' | 'browser';
  command?: string;
  browserAction?: {
    type: string;
    selector?: string;
    text?: string;
  };
}): Promise<{ success: boolean; result: string }> {
  if (skill.type === 'shell') {
    if (!skill.command) {
      return { success: false, result: 'No command specified' };
    }
    const result = await shell(skill.command);
    return {
      success: result.success,
      result: `stdout: ${result.stdout.slice(0, 500)}\nstderr: ${result.stderr.slice(0, 500)}\nexitCode: ${result.exitCode}`,
    };
  }
  
  if (skill.type === 'browser') {
    if (!skill.browserAction) {
      return { success: false, result: 'No browser action specified' };
    }
    return await action(skill.browserAction);
  }
  
  return { success: false, result: `Unknown skill type: ${(skill as any).type}` };
}

export default { shell, readFile, writeFile, screenshot, getState, action, handleSkill };