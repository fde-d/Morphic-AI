import { describe, expect, it } from "vitest";
import { evaluateGoldens, type GoldenRow } from "./goldens.js";

describe("elicit goldens", () => {
  it("passes schema-valid expected app-spec key fields without fallback", () => {
    const rows: GoldenRow[] = [
      {
        id: "pipeline",
        answers: { workflow: "pipeline", hero: "deadlines", actions: ["add-note", "update-deal-stage"] },
        expected: {
          title: "HubSpot pipeline console",
          defaultViewId: "deadlines",
          views: ["deadlines", "followups"],
          actions: ["add-note", "update-deal-stage"],
        },
      },
    ];

    const summary = evaluateGoldens(rows);
    expect(summary.rate).toBe(1);
    expect(summary.results[0]?.reasons).toEqual([]);
  });

  it("fails when a key field drifts", () => {
    const summary = evaluateGoldens([
      {
        id: "drift",
        answers: { workflow: "pipeline", hero: "deadlines", actions: [] },
        expected: {
          title: "Wrong",
          defaultViewId: "deadlines",
          views: ["deadlines", "followups"],
          actions: [],
        },
      },
    ]);

    expect(summary.rate).toBe(0);
    expect(summary.results[0]?.reasons.join(" ")).toMatch(/title/);
  });
});
