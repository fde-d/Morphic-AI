import { describe, it, expect } from "vitest";
import { bandFor, isActionRequired, toClassifiedEmail, Classification, type GmailEmailFields } from "./types.js";

describe("bandFor", () => {
  it("maps confidence scores to UX bands at the documented thresholds", () => {
    expect(bandFor(0.95)).toBe("high");
    expect(bandFor(0.8)).toBe("high");
    expect(bandFor(0.79)).toBe("medium");
    expect(bandFor(0.5)).toBe("medium");
    expect(bandFor(0.49)).toBe("low");
  });
});

describe("isActionRequired", () => {
  it("is true only for needs_reply and needs_action", () => {
    expect(isActionRequired("needs_reply")).toBe(true);
    expect(isActionRequired("needs_action")).toBe(true);
    expect(isActionRequired("fyi")).toBe(false);
    expect(isActionRequired("ignore")).toBe(false);
  });
});

describe("toClassifiedEmail", () => {
  it("attaches the derived band and keeps no body field", () => {
    const meta: GmailEmailFields = {
      id: "1",
      threadId: "1",
      from: { name: "A", email: "a@b.com" },
      subject: "s",
      snippet: "snip",
      receivedAt: "2026-06-28T09:00:00Z",
      gmailLabelIds: [],
    };
    const classification = Classification.parse({
      actionClass: "needs_reply",
      actionType: "reply",
      confidence: 0.6,
      evidence: "can you reply",
      dueDate: null,
      senderImportance: "normal",
    });
    const ce = toClassifiedEmail(meta, classification);
    expect(ce.band).toBe("medium");
    expect(ce).not.toHaveProperty("body");
  });
});
