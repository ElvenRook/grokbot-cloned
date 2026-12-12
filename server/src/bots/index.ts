/**
 * Bot Personalities — Four core bots with distinct roles, skills, and appearances
 */

export * as oracle from './oracle.js';
export * as forge from './forge.js';
export * as orbit from './orbit.js';
export * as lumin from './lumin.js';

export type { 
  LLMMessage, 
  LLMResponse, 
  LLMConfig 
} from '../llm.js'

export type { 
  Row, 
  appendRow 
} from '../loop.js'