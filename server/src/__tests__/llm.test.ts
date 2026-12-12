import { chat, buildMessages, type LLMMessage, type LLMResponse, type LLMConfig } from 'server/llm';

describe("LLM Bridge", () => {
  describe("buildMessages", () => {
    it("should build messages with system prompt, history, and user message", () => {
      const systemPrompt = "You are a helpful assistant.";
      const conversationHistory: LLMMessage[] = [
        { role: "user", content: "Hello" },
        { role: "assistant", content: "Hi there!" },
      ];
      const userMessage = "How are you?";

      const messages = buildMessages(systemPrompt, conversationHistory, userMessage);

      expect(messages).toHaveLength(4);
      expect(messages[0].role).toBe("system");
      expect(messages[0].content).toBe(systemPrompt);
      expect(messages[1].role).toBe("user");
      expect(messages[1].content).toBe("Hello");
      expect(messages[2].role).toBe("assistant");
      expect(messages[2].content).toBe("Hi there!");
      expect(messages[3].role).toBe("user");
      expect(messages[3].content).toBe(userMessage);
    });

    it("should work with empty conversation history", () => {
      const systemPrompt = "You are a helpful assistant.";
      const userMessage = "Hello";

      const messages = buildMessages(systemPrompt, [], userMessage);

      expect(messages).toHaveLength(2);
      expect(messages[0].role).toBe("system");
      expect(messages[1].role).toBe("user");
      expect(messages[1].content).toBe(userMessage);
    });
  });

  describe("chat", () => {
    it("should return a response with proper structure", async () => {
      const messages: LLMMessage[] = [
        { role: "system", content: "You are Oracle, the thinker." },
        { role: "user", content: "What is 2 + 2?" },
      ];

      const config: LLMConfig = {
        model: "local-llm",
        temperature: 0.3,
        maxTokens: 100,
      };

      const response = await chat(messages, config);

      expect(response).toBeDefined();
      expect(typeof response.text).toBe("string");
      expect(response.text.length).toBeGreaterThan(0);
      expect(response.usage).toBeDefined();
      expect(response.usage.promptTokens).toBeDefined();
      expect(response.usage.completionTokens).toBeDefined();
      expect(response.usage.totalTokens).toBeDefined();
    });

    it("should include system prompt in mock response", async () => {
      const messages: LLMMessage[] = [
        { role: "system", content: "You are Oracle, the thinker." },
        { role: "user", content: "Test message" },
      ];

      const config: LLMConfig = {
        model: "local-llm",
        temperature: 0.3,
        maxTokens: 50,
      };

      const response = await chat(messages, config);

      expect(response.text).toContain("Oracle");
      expect(response.text).toContain("mock mode");
    });
  });
});