import { describe, it, expect } from "vitest";
import { computeMetrics, type EvalCase } from "./metrics.js";

const c = (id: string, predicted: EvalCase["predicted"], actual: EvalCase["actual"]): EvalCase => ({
  id,
  predicted,
  actual,
});

describe("computeMetrics", () => {
  it("treats needs_reply and needs_action together as the positive class", () => {
    const cases = [
      c("a", "needs_reply", "needs_action"), // both positive -> TP
      c("b", "fyi", "ignore"), // both negative -> TN
    ];
    const m = computeMetrics(cases);
    expect(m.truePositive).toBe(1);
    expect(m.trueNegative).toBe(1);
    expect(m.recall).toBe(1);
  });

  it("counts an action email called fyi as a false negative and records it", () => {
    const cases = [c("miss", "fyi", "needs_reply"), c("hit", "needs_reply", "needs_reply")];
    const m = computeMetrics(cases);
    expect(m.falseNegative).toBe(1);
    expect(m.recall).toBeCloseTo(0.5);
    expect(m.falseNegatives.map((x) => x.id)).toEqual(["miss"]);
  });

  it("computes precision from false positives", () => {
    const cases = [c("fp", "needs_action", "fyi"), c("tp", "needs_action", "needs_action")];
    const m = computeMetrics(cases);
    expect(m.falsePositive).toBe(1);
    expect(m.precision).toBeCloseTo(0.5);
  });

  it("reports 4-class accuracy distinct from binary recall", () => {
    // Predicted needs_reply, actual needs_action: positive/positive (recall ok)
    // but not an exact class match.
    const m = computeMetrics([c("x", "needs_reply", "needs_action")]);
    expect(m.recall).toBe(1);
    expect(m.classAccuracy).toBe(0);
  });

  it("accepts a per-vendor positive label set", () => {
    const hubspotPositive = new Set(["overdue_task", "stalled_deal", "unanswered_ticket"]);
    const cases = [
      c("task", "overdue_task", "overdue_task"),
      c("deal", "fyi", "stalled_deal"),
      c("note", "fyi", "fyi"),
    ];
    const m = computeMetrics(cases, { positiveLabels: hubspotPositive });
    expect(m.truePositive).toBe(1);
    expect(m.falseNegative).toBe(1);
    expect(m.trueNegative).toBe(1);
    expect(m.recall).toBeCloseTo(0.5);
  });
});
