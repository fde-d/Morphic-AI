import { describe, it, expect } from "vitest";
import { bandFor, isActionRequired, isValidDueDate, toClassifiedEmail, Classification, type GmailEmailFields } from "./types.js";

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
  it("is true for actionable Gmail and HubSpot labels", () => {
    expect(isActionRequired("needs_reply")).toBe(true);
    expect(isActionRequired("needs_action")).toBe(true);
    expect(isActionRequired("stalled_deal")).toBe(true);
    expect(isActionRequired("overdue_task")).toBe(true);
    expect(isActionRequired("unanswered_ticket")).toBe(true);
    expect(isActionRequired("fyi")).toBe(false);
    expect(isActionRequired("ignore")).toBe(false);
  });
});

describe("Classification", () => {
  it("accepts manifest-specific action labels", () => {
    expect(() =>
      Classification.parse({
        actionClass: "overdue_task",
        actionType: null,
        confidence: 1,
        evidence: "overdue_task by rule",
        dueDate: null,
        senderImportance: "normal",
      }),
    ).not.toThrow();
  });
});

describe("Classification dueDate", () => {
  it("accepts null, ISO dates, and ISO date-times", () => {
    expect(isValidDueDate("2026-07-03")).toBe(true);
    expect(isValidDueDate("2026-07-03T10:30:00Z")).toBe(true);
    expect(() =>
      Classification.parse({
        actionClass: "needs_action",
        actionType: "deadline",
        confidence: 0.8,
        evidence: "due Friday",
        dueDate: "2026-07-03",
        senderImportance: "normal",
      }),
    ).not.toThrow();
    expect(() =>
      Classification.parse({
        actionClass: "needs_action",
        actionType: "deadline",
        confidence: 0.8,
        evidence: "no date",
        dueDate: null,
        senderImportance: "normal",
      }),
    ).not.toThrow();
  });

  it("rejects empty, vague, and impossible due dates", () => {
    expect(isValidDueDate("")).toBe(false);
    expect(isValidDueDate("TBD")).toBe(false);
    expect(isValidDueDate("2026-02-31")).toBe(false);
    expect(() =>
      Classification.parse({
        actionClass: "needs_action",
        actionType: "deadline",
        confidence: 0.8,
        evidence: "date unknown",
        dueDate: "TBD",
        senderImportance: "normal",
      }),
    ).toThrow(/dueDate/);
  });
});

describe("Classification evidence", () => {
  it("requires a non-empty trust quote and trims surrounding whitespace", () => {
    const parsed = Classification.parse({
      actionClass: "needs_reply",
      actionType: "reply",
      confidence: 0.8,
      evidence: "  please reply by Friday  ",
      dueDate: null,
      senderImportance: "normal",
    });

    expect(parsed.evidence).toBe("please reply by Friday");
    expect(() =>
      Classification.parse({
        actionClass: "needs_reply",
        actionType: "reply",
        confidence: 0.8,
        evidence: "   ",
        dueDate: null,
        senderImportance: "normal",
      }),
    ).toThrow(/evidence/);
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
