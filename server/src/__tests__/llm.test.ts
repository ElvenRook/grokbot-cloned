import { chat, buildMessages, type LLMMessage, type LLMConfig } from '../llm.js';
import assert from 'node:assert/strict';

// ---------- buildMessages ----------

const systemPrompt = "You are a helpful assistant.";
const conversationHistory: LLMMessage[] = [
  { role: "user", content: "Hello" },
  { role: "assistant", content: "Hi there!" },
];

const messages = buildMessages(systemPrompt, conversationHistory, "How are you?");
assert.equal(messages.length, 4);
assert.equal(messages[0].role, "system");
assert.equal(messages[0].content, systemPrompt);
assert.equal(messages[1].role, "user");
assert.equal(messages[1].content, "Hello");
assert.equal(messages[2].role, "assistant");
assert.equal(messages[2].content, "Hi there!");
assert.equal(messages[3].role, "user");
assert.equal(messages[3].content, "How are you?");

const empty = buildMessages(systemPrompt, [], "Hello");
assert.equal(empty.length, 2);
assert.equal(empty[0].role, "system");
assert.equal(empty[1].content, "Hello");

// ---------- chat (mock mode, no model required) ----------

const config: LLMConfig = {
  model: "local-llm",
  temperature: 0.3,
  maxTokens: 100,
};

const response = await chat(
  [
    { role: "system", content: "You are Oracle, the thinker." },
    { role: "user", content: "What is 2 + 2?" },
  ],
  config
);
assert.ok(response);
assert.equal(typeof response.text, "string");
assert.ok(response.text.length > 0);
assert.ok(response.usage);
assert.ok(response.usage.promptTokens);
assert.ok(response.usage.completionTokens);
assert.ok(response.usage.totalTokens);

const oracleResponse = await chat(
  [
    { role: "system", content: "You are Oracle, the thinker." },
    { role: "user", content: "Test message" },
  ],
  { model: "local-llm", temperature: 0.3, maxTokens: 50 }
);
assert.ok(oracleResponse.text.includes("Oracle"));
assert.ok(oracleResponse.text.includes("mock mode"));
