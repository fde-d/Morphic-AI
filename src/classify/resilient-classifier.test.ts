import { describe, expect, it } from "vitest";
import { CONFIDENCE_HIGH, Classification } from "../spine/types.js";
import type { RawMessage } from "../ingest/types.js";
import type { Classifier } from "./types.js";
import { ResilientClassifier } from "./resilient-classifier.js";
import { makeMessage } from "../test-helpers.js";

function verdict(confidence: number): Classification {
  return Classification.parse({
    actionClass: "needs_reply",
    actionType: "reply",
    confidence,
    evidence: "please reply",
    dueDate: null,
    senderImportance: "normal",
  });
}

function stub(fn: (msg: RawMessage) => Promise<Classification>): Classifier & { calls: number } {
  const c = {
    calls: 0,
    classify(msg: RawMessage) {
      c.calls += 1;
      return fn(msg);
    },
  };
  return c;
}

const ok = (confidence = 0.92) => stub(() => Promise.resolve(verdict(confidence)));
const failing = () => stub(() => Promise.reject(new Error("api down")));

describe("ResilientClassifier", () => {
  it("passes primary verdicts through untouched when healthy", async () => {
    const primary = ok(0.92);
    const fallback = ok(0.6);
    const r = new ResilientClassifier(primary, fallback);
    const v = await r.classify(makeMessage());
    expect(v.confidence).toBe(0.92);
    expect(fallback.calls).toBe(0);
  });

  it("falls back on primary error instead of failing the sync (recall-first)", async () => {
    const fallback = ok(0.6);
    const r = new ResilientClassifier(failing(), fallback);
    const v = await r.classify(makeMessage());
    expect(v.actionClass).toBe("needs_reply"); // email still classified, not dropped
    expect(fallback.calls).toBe(1);
  });

  it("clamps degraded confidence below the high band — no instant push, reads 'not sure'", async () => {
    const overconfidentFallback = ok(0.95);
    const r = new ResilientClassifier(failing(), overconfidentFallback);
    const v = await r.classify(makeMessage());
    expect(v.confidence).toBeLessThan(CONFIDENCE_HIGH);
  });

  it("stops calling the LLM past the budget and resumes after the window rolls", async () => {
    let t = 0;
    const primary = ok();
    const fallback = ok(0.6);
    const r = new ResilientClassifier(primary, fallback, {
      budget: 2,
      windowMs: 1000,
      now: () => t,
    });

    await r.classify(makeMessage());
    await r.classify(makeMessage());
    await r.classify(makeMessage()); // over budget → heuristic
    expect(primary.calls).toBe(2);
    expect(fallback.calls).toBe(1);

    t = 1000; // window rolls over → primary again
    await r.classify(makeMessage());
    expect(primary.calls).toBe(3);
  });

  it("budget 0 disables the ceiling", async () => {
    const primary = ok();
    const r = new ResilientClassifier(primary, ok(0.6), { budget: 0 });
    for (let i = 0; i < 5; i += 1) await r.classify(makeMessage());
    expect(primary.calls).toBe(5);
  });
});
