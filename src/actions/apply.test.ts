import { describe, expect, it } from "vitest";
import { InMemorySpineStore } from "../spine/store.js";
import { Classification, toClassifiedEmail, type ClassifiedEmail } from "../spine/types.js";
import { MockWriter, type GmailWriter } from "./writer.js";
import { ActionError, applyAction } from "./apply.js";

function email(id: string): ClassifiedEmail {
  return toClassifiedEmail(
    {
      id,
      threadId: `thread-${id}`,
      from: { name: id, email: `${id}@x.com` },
      subject: `s ${id}`,
      snippet: "…",
      receivedAt: "2026-07-01T00:00:00Z",
      gmailLabelIds: ["INBOX"],
    },
    Classification.parse({
      actionClass: "needs_reply",
      actionType: "reply",
      confidence: 0.8,
      evidence: id,
      dueDate: null,
      senderImportance: "normal",
    }),
  );
}

function setup() {
  const store = new InMemorySpineStore();
  store.upsert([email("a"), email("b")]);
  const writer = new MockWriter();
  return { store, writer };
}

const NOW = new Date("2026-07-01T12:00:00Z");

describe("applyAction", () => {
  it("done: archives the thread (remove INBOX+UNREAD) and drops it from the spine", async () => {
    const { store, writer } = setup();
    const res = await applyAction({ store, writer }, { id: "a", kind: "done" }, NOW);
    expect(res.kind).toBe("done");
    expect(writer.calls).toEqual([{ threadId: "thread-a", add: [], remove: ["INBOX", "UNREAD"] }]);
    expect(store.get("a")).toBeUndefined();
    expect(store.all().map((e) => e.id)).toEqual(["b"]);
  });

  it("archive: removes only INBOX", async () => {
    const { store, writer } = setup();
    await applyAction({ store, writer }, { id: "a", kind: "archive" }, NOW);
    expect(writer.calls[0]?.remove).toEqual(["INBOX"]);
    expect(store.get("a")).toBeUndefined();
  });

  it("snooze: stamps snoozedUntil, keeps the email, never calls Gmail", async () => {
    const { store, writer } = setup();
    const res = await applyAction({ store, writer }, { id: "a", kind: "snooze" }, NOW);
    expect(writer.calls).toHaveLength(0);
    expect(store.get("a")).toBeDefined();
    expect(res.snoozedUntil).toBe("2026-07-02T12:00:00.000Z"); // +1 day default
    expect(store.get("a")?.snoozedUntil).toBe(res.snoozedUntil);
  });

  it("snooze: honors an explicit snoozeUntil", async () => {
    const { store, writer } = setup();
    const res = await applyAction(
      { store, writer },
      { id: "a", kind: "snooze", snoozeUntil: "2026-07-05T09:00:00Z" },
      NOW,
    );
    expect(res.snoozedUntil).toBe("2026-07-05T09:00:00Z");
  });

  it("leaves the spine untouched when the Gmail write fails (reconcile guarantee)", async () => {
    const { store } = setup();
    const failing: GmailWriter = {
      modifyThread: () => Promise.reject(new Error("insufficient scope")),
    };
    await expect(applyAction({ store, writer: failing }, { id: "a", kind: "done" }, NOW)).rejects.toThrow(
      "insufficient scope",
    );
    // Not dropped — the client can safely roll back its optimistic removal.
    expect(store.get("a")).toBeDefined();
  });

  it("throws ActionError not_found for an unknown id", async () => {
    const { store, writer } = setup();
    await expect(
      applyAction({ store, writer }, { id: "ghost", kind: "done" }, NOW),
    ).rejects.toBeInstanceOf(ActionError);
  });
});
