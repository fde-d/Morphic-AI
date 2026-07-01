import { describe, expect, it } from "vitest";
import { actionTypeLabel, bandDisplay, duePill, importanceLabel } from "./format.js";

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
  it("marks high confidence green with text", () => {
    expect(bandDisplay("high")).toEqual({ tone: "high", label: "High confidence" });
  });

  it("marks borderline items not-sure (recall-first, stays in queue)", () => {
    expect(bandDisplay("medium").tone).toBe("medium");
    expect(bandDisplay("medium").label).toMatch(/not sure/i);
  });

  it("marks low confidence with a tap-to-check prompt", () => {
    expect(bandDisplay("low").label).toMatch(/tap to check/i);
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
