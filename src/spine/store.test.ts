import { describe, expect, it } from "vitest";
import { Classification, toClassifiedEmail } from "./types.js";
import type { ActionClass, ClassifiedEmail } from "./types.js";
import { InMemorySpineStore } from "./store.js";

function make(id: string, actionClass: ActionClass = "needs_reply"): ClassifiedEmail {
  return toClassifiedEmail(
    {
      id,
      threadId: `t-${id}`,
      from: { name: id, email: `${id}@x.com` },
      subject: `subject ${id}`,
      snippet: "…",
      receivedAt: "2026-07-01T00:00:00Z",
      gmailLabelIds: [],
    },
    Classification.parse({
      actionClass,
      actionType: null,
      confidence: 0.7,
      evidence: id,
      dueDate: null,
      senderImportance: "normal",
    }),
  );
}

describe("InMemorySpineStore", () => {
  it("counts only newly added ids on upsert", () => {
    const store = new InMemorySpineStore();
    expect(store.upsert([make("a"), make("b")]).added).toBe(2);
    expect(store.upsert([make("b"), make("c")]).added).toBe(1); // b already present
    expect(store.all()).toHaveLength(3);
  });

  it("replaces an existing email in place (re-classification), no duplicate", () => {
    const store = new InMemorySpineStore();
    store.upsert([make("a", "fyi")]);
    store.upsert([make("a", "needs_action")]);
    expect(store.all()).toHaveLength(1);
    expect(store.all()[0]?.classification.actionClass).toBe("needs_action");
  });

  it("remembers cursor and syncedAt", () => {
    const store = new InMemorySpineStore();
    store.setCursor("5555");
    store.markSynced("2026-07-01T10:00:00Z");
    expect(store.cursor()).toBe("5555");
    expect(store.syncedAt()).toBe("2026-07-01T10:00:00Z");
  });

  it("rehydrates from a snapshot", () => {
    const seed = new InMemorySpineStore();
    seed.upsert([make("a")]);
    seed.setCursor("42");
    const restored = new InMemorySpineStore(seed.snapshot());
    expect(restored.all()).toHaveLength(1);
    expect(restored.cursor()).toBe("42");
  });

  it("remove drops an email and reports whether it existed", () => {
    const store = new InMemorySpineStore();
    store.upsert([make("a"), make("b")]);
    expect(store.remove("a")).toBe(true);
    expect(store.remove("a")).toBe(false); // already gone
    expect(store.all().map((e) => e.id)).toEqual(["b"]);
  });

  it("setSnooze stamps snoozedUntil, or reports a miss", () => {
    const store = new InMemorySpineStore();
    store.upsert([make("a")]);
    expect(store.setSnooze("a", "2026-07-02T08:00:00Z")).toBe(true);
    expect(store.get("a")?.snoozedUntil).toBe("2026-07-02T08:00:00Z");
    expect(store.setSnooze("missing", "2026-07-02T08:00:00Z")).toBe(false);
  });

  it("can replace the whole snapshot for replayable demos", () => {
    const store = new InMemorySpineStore({
      emails: [make("old")],
      cursor: "old-cursor",
      syncedAt: "2026-07-01T10:00:00Z",
    });

    store.replace({
      emails: [make("new")],
      cursor: "new-cursor",
      syncedAt: "2026-07-08T16:00:00Z",
    });

    expect(store.all().map((email) => email.id)).toEqual(["new"]);
    expect(store.cursor()).toBe("new-cursor");
    expect(store.syncedAt()).toBe("2026-07-08T16:00:00Z");
  });
});
