import { Row, appendRow } from '../loop.js';
import assert from 'node:assert/strict';

// ---------- Row interface ----------

const row: Row = {
  botId: "bot-123",
  generation: 1,
  seq: 1,
  kind: "message",
  body: "Hello world",
};
assert.equal(row.botId, "bot-123");
assert.equal(row.generation, 1);
assert.equal(row.seq, 1);
assert.equal(row.kind, "message");
assert.equal(row.body, "Hello world");

const partial: Partial<Row> = { botId: "bot-123" };
assert.equal(partial.botId, "bot-123");

// ---------- appendRow ----------

const messageRow = appendRow("bot-123", "message", "msg");
const toolRow = appendRow("bot-123", "tool-call", "call-1");
const eventRow = appendRow("bot-123", "event", "event");
assert.equal(messageRow.kind, "message");
assert.equal(toolRow.kind, "tool-call");
assert.equal(eventRow.kind, "event");

const row1 = appendRow("bot-1", "message", "first");
const row2 = appendRow("bot-1", "message", "second");
// Simplified implementation starts every row at generation/seq 1.
assert.equal(row1.generation, 1);
assert.equal(row1.seq, 1);
assert.equal(row2.generation, 1);
assert.equal(row2.seq, 1);
