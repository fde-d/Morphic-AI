import { describe, expect, it } from "vitest";
import { isoOrUndefined, toItem } from "./map.js";
import type { HubSpotRecord } from "./types.js";

function record(properties: Record<string, string | null>): HubSpotRecord {
  return {
    id: "42",
    properties,
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-02T00:00:00.000Z",
    archived: false,
  };
}

describe("toItem", () => {
  it("maps a contact with full name and email into title + parties", () => {
    const item = toItem("contacts", record({ firstname: "Ada", lastname: "Lovelace", email: "ada@example.com" }));
    expect(item.id).toBe("hubspot:contacts:42");
    expect(item.title).toBe("Ada Lovelace");
    expect(item.parties).toEqual([{ name: "Ada Lovelace", email: "ada@example.com" }]);
  });

  it("falls back to email then id when a contact has no name", () => {
    expect(toItem("contacts", record({ email: "x@y.z" })).title).toBe("x@y.z");
    expect(toItem("contacts", record({})).title).toBe("contact 42");
  });

  it("maps a deal's closedate to dueDate and dealstage to status", () => {
    const item = toItem("deals", record({ dealname: "Big deal", dealstage: "presentationscheduled", closedate: "2026-08-01T00:00:00.000Z" }));
    expect(item.title).toBe("Big deal");
    expect(item.status).toBe("presentationscheduled");
    expect(item.dueDate).toBe("2026-08-01T00:00:00.000Z");
  });

  it("normalizes a task's epoch-ms hs_timestamp to ISO dueDate", () => {
    const item = toItem("tasks", record({ hs_task_subject: "Call back", hs_timestamp: "1753996800000" }));
    expect(item.dueDate).toBe(new Date(1753996800000).toISOString());
  });

  it("builds a portal deep link when portalId is known", () => {
    const item = toItem("tickets", record({ subject: "Bug" }), "12345");
    expect(item.sourceRef).toBe("https://app.hubspot.com/contacts/12345/record/0-5/42");
  });
});

describe("isoOrUndefined", () => {
  it("passes through ISO, converts epoch-ms, drops garbage", () => {
    expect(isoOrUndefined("2026-08-01T00:00:00.000Z")).toBe("2026-08-01T00:00:00.000Z");
    expect(isoOrUndefined("1753996800000")).toBe(new Date(1753996800000).toISOString());
    expect(isoOrUndefined("TBD")).toBeUndefined();
    expect(isoOrUndefined(null)).toBeUndefined();
    expect(isoOrUndefined("")).toBeUndefined();
  });
});
