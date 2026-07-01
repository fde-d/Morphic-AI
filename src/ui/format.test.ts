import { describe, expect, it } from "vitest";
import { actionTypeLabel, bandDisplay, confidencePct, duePill, importanceLabel } from "./format.js";

describe("duePill", () => {
  const now = new Date("2026-07-01T09:00:00Z");

  it("returns null when there is no due date", () => {
    expect(duePill(null, now)).toBeNull();
  });

  it("returns null for an unparseable date", () => {
    expect(duePill("not-a-date", now)).toBeNull();
  });

  it("flags a past due date as overdue", () => {
    expect(duePill("2026-06-30T09:00:00Z", now)).toEqual({ tone: "overdue", label: "Overdue" });
  });

  it("flags later-today (calendar day, not 24h) as Today", () => {
    expect(duePill("2026-07-01T23:00:00Z", now)).toEqual({ tone: "today", label: "Today" });
  });

  it("labels the next calendar day Tomorrow", () => {
    expect(duePill("2026-07-02T09:00:00Z", now)).toEqual({ tone: "week", label: "Tomorrow" });
  });

  it("labels within-a-week as amber with a day count", () => {
    expect(duePill("2026-07-04T09:00:00Z", now)).toEqual({ tone: "week", label: "In 3 days" });
  });

  it("labels beyond a week as later with a short date", () => {
    const pill = duePill("2026-08-01T09:00:00Z", now);
    expect(pill?.tone).toBe("later");
    expect(pill?.label).toMatch(/Aug/);
  });
});

describe("bandDisplay", () => {
  it("marks high confidence green with text, not actionable", () => {
    expect(bandDisplay("high")).toEqual({ tone: "high", label: "High confidence", actionable: false });
  });

  it("marks borderline items not-sure and actionable (recall-first, stays in queue)", () => {
    expect(bandDisplay("medium").tone).toBe("medium");
    expect(bandDisplay("medium").label).toMatch(/not sure/i);
    expect(bandDisplay("medium").actionable).toBe(true);
  });

  it("marks low confidence actionable so the user can verify", () => {
    expect(bandDisplay("low").label).toMatch(/low confidence/i);
    expect(bandDisplay("low").actionable).toBe(true);
  });
});

describe("confidencePct", () => {
  it("renders the score as a whole percent", () => {
    expect(confidencePct(0.92)).toBe("92%");
    expect(confidencePct(0.6)).toBe("60%");
  });

  it("clamps out-of-range scores", () => {
    expect(confidencePct(1.4)).toBe("100%");
    expect(confidencePct(-0.2)).toBe("0%");
  });
});

describe("actionTypeLabel", () => {
  it("maps each action type to a chip label", () => {
    expect(actionTypeLabel("reply")).toBe("Reply");
    expect(actionTypeLabel("deadline")).toBe("Deadline");
    expect(actionTypeLabel("form")).toBe("Form");
    expect(actionTypeLabel("rsvp")).toBe("RSVP");
    expect(actionTypeLabel("other")).toBe("Action");
  });

  it("renders no chip when there is no specific action type", () => {
    expect(actionTypeLabel(null)).toBeNull();
  });
});

describe("importanceLabel", () => {
  it("labels each importance band", () => {
    expect(importanceLabel("high")).toBe("Important sender");
    expect(importanceLabel("normal")).toBe("Contact");
    expect(importanceLabel("low")).toBe("Low priority");
  });
});
