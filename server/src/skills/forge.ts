/**
 * Forge Skills — Computer use and tool execution tools
 * 
 * These skills handle computer operations, file management, and system tasks.
 * The agent loop dispatches these when the model needs to perform actions.
 * 
 * Uses the computer module for shell and browser operations.
 * In production, these would be sandboxed and require user approval for 
 * side-effect operations.
 */

import { execute as computerExecute, type ForgeSkill } from '@/server/src/computer';

export type ForgeSkill = 
  | { type: 'shell'; command: string; cwd?: string }
  | { type: 'read_file'; path: string }
  | { type: 'write_file'; path: string; content: string }
  | { type: 'list_dir'; path: string }
  | { type: 'search_files'; pattern: string; path?: string };

/**
 * Execute a Forge skill using the computer module.
 * Returns a result object the agent can use in its response.
 */
export async function execute(skill: ForgeSkill): Promise<object> {
  const { type } = skill;

  switch (type) {
    case 'shell': {
      const { command, cwd } = skill;
      const result = await computerExecute({
        type: 'shell',
        command,
        ...(cwd && { cwd }),
      });
      return {
        ...result,
        ...(result.success && { stdout: result.result?.slice(0, 1000) }),
      };
    }

    case 'read_file': {
      const { path: filePath } = skill;
      const content = await computerExecute({
        type: 'read_file',
        path: filePath,
      });
      return {
        ...result,
        ...(content.success && { content: content.result?.slice(0, 2000) }),
      };
    }

    case 'write_file': {
      const { path: filePath, content: fileContent } = skill;
      const writeResult = await computerExecute({
        type: 'write_file',
        path: filePath,
        content: fileContent,
      });
      return {
        ...writeResult,
        ...(writeResult.success && { message: `Wrote to ${filePath}` }),
      };
    }

    case 'list_dir': {
      const { path: dirPath } = skill;
      const listResult = await computerExecute({
        type: 'list_dir',
        path: dirPath,
      });
      return {
        ...listResult,
        ...(listResult.success && { listing: listResult.result?.slice(0, 500) }),
      };
    }

    case 'search_files': {
      const { pattern, path: searchPath } = skill;
      const searchResult = await computerExecute({
        type: 'search_files',
        pattern,
        path: searchPath,
      });
      return {
        ...searchResult,
        ...(searchResult.success && { matches: searchResult.result?.slice(0, 500) }),
      };
    }

    default:
      return {
        success: false,
        error: `Unknown Forge skill type: ${type}`,
      };
  }
}

export default { execute };