import { describe, it, expect } from "vitest";
import { MockIngest } from "./mock.js";
import { MockClassifier } from "../classify/mock-classifier.js";
import { makeMessage } from "../test-helpers.js";
import { toClassifiedEmail } from "../spine/types.js";

describe("MockIngest", () => {
  const messages = [
    makeMessage({ id: "m1", receivedAt: "2026-06-28T09:00:00Z" }),
    makeMessage({ id: "m2", receivedAt: "2026-06-28T10:00:00Z" }),
  ];

  it("returns all messages and the newest cursor on a cold poll", async () => {
    const batch = await new MockIngest(messages).poll();
    expect(batch.messages.map((m) => m.meta.id)).toEqual(["m1", "m2"]);
    expect(batch.cursor).toBe("2026-06-28T10:00:00Z");
  });

  it("returns only messages newer than the cursor (resumable)", async () => {
    const batch = await new MockIngest(messages).poll("2026-06-28T09:00:00Z");
    expect(batch.messages.map((m) => m.meta.id)).toEqual(["m2"]);
  });

  it("feeds end-to-end into the classifier + spine without a body leak", async () => {
    const batch = await new MockIngest(messages).poll();
    const classifier = new MockClassifier();
    for (const raw of batch.messages) {
      const classification = await classifier.classify(raw);
      const stored = toClassifiedEmail(raw.meta, classification);
      expect(stored).not.toHaveProperty("body");
      expect(stored.classification.actionClass).toBeDefined();
    }
  });
});
