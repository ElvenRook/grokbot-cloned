/**
 * Agent Loop
 * Per-Bot serial queue for handling turns
 *
 * Receives user text -> sends to LLM -> returns text -> appends to conversation
 */

export interface Row {
  botId: string;
  generation: number;
  seq: number;
  kind: string;
  body: string;
}

export function appendRow(botId: string, kind: string, body: string): Row {
  // Simplified: create row and emit hub event
  const row: Row = { botId, generation: 1, seq: 1, kind, body };
  return row;
}
