/**
 * Bot Personalities — Four core bots with distinct roles, skills, and appearances
 */

export * from './oracle'
export * from './forge'
export * from './orbit'
export * from './lumin'

export type { 
  OracleSkill, 
  ForgeSkill, 
  OrbitSkill, 
  LuminSkill 
} from '@/server/src/skills'

export type { 
  LLMMessage, 
  LLMResponse, 
  LLMConfig 
} from '../llm'

export type { 
  Row, 
  appendRow 
} from '../loop'