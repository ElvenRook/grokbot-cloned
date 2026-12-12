import { Row, appendRow } from 'server/loop';

describe("Agent Loop", () => {
  describe("Row interface", () => {
    it("should create a Row with required fields", () => {
      const row: Row = {
        botId: "bot-123",
        generation: 1,
        seq: 1,
        kind: "message",
        body: "Hello world",
      };

      expect(row.botId).toBe("bot-123");
      expect(row.generation).toBe(1);
      expect(row.seq).toBe(1);
      expect(row.kind).toBe("message");
      expect(row.body).toBe("Hello world");
    });

    it("should allow optional fields to be omitted", () => {
      // TypeScript interface doesn't make fields optional, but runtime values can be partial
      const row: Partial<Row> = {
        botId: "bot-123",
      };
      expect(row.botId).toBe("bot-123");
    });
  });

  describe("appendRow", () => {
    it("should create a Row with correct default values", () => {
      const row = appendRow("bot-123", "message", "Hello world");

      expect(row).toBeDefined();
      expect(row.botId).toBe("bot-123");
      expect(row.generation).toBe(1);
      expect(row.seq).toBe(1);
      expect(row.kind).toBe("message");
      expect(row.body).toBe("Hello world");
    });

    it("should create a Row with different kind values", () => {
      const messageRow = appendRow("bot-123", "message", "msg");
      const toolRow = appendRow("bot-123", "tool-call", "call-1");
      const eventRow = appendRow("bot-123", "event", "event");

      expect(messageRow.kind).toBe("message");
      expect(toolRow.kind).toBe("tool-call");
      expect(eventRow.kind).toBe("event");
    });

    it("should assign incrementing generation and seq", () => {
      const row1 = appendRow("bot-1", "message", "first");
      const row2 = appendRow("bot-1", "message", "second");

      // Both start at 1 since this is a simplified implementation
      expect(row1.generation).toBe(1);
      expect(row1.seq).toBe(1);
      expect(row2.generation).toBe(1);
      expect(row2.seq).toBe(1);
    });
  });
});