import { describe, expect, it } from "vitest";
import { Classification, toClassifiedEmail } from "../spine/types.js";
import type { ActionClass, ClassifiedEmail, GmailEmailFields } from "../spine/types.js";
import { InMemorySpineStore } from "../spine/store.js";
import { InMemoryNotifyState } from "./state.js";
import { MockNotifier } from "./types.js";
import { pushNewActions, sendDigestIfDue, sendDigestNow } from "./notify.js";

const NOW = new Date("2026-07-01T12:00:00Z");

function make(id: string, actionClass: ActionClass, confidence = 0.9): ClassifiedEmail {
  const meta: GmailEmailFields = {
    id,
    threadId: `t-${id}`,
    from: { name: id, email: `${id}@example.com` },
    subject: id,
    snippet: id,
    receivedAt: "2026-07-01T00:00:00Z",
    gmailLabelIds: [],
  };
  const classification = Classification.parse({
    actionClass,
    actionType: null,
    confidence,
    evidence: id,
    dueDate: null,
    senderImportance: "normal",
  });
  return toClassifiedEmail(meta, classification);
}

function deps(emails: ClassifiedEmail[]) {
  const store = new InMemorySpineStore({ emails });
  const state = new InMemoryNotifyState();
  const notifier = new MockNotifier();
  return { store, state, notifier };
}

describe("pushNewActions", () => {
  it("pushes each high-confidence action once, then stays quiet", async () => {
    const d = deps([make("a", "needs_reply"), make("fyi", "fyi")]);
    expect(await pushNewActions(d, NOW)).toBe(1);
    expect(d.notifier.sent.map((p) => p.tag)).toEqual(["a"]);

    // Second sync with the same spine: nothing new, nothing pushed.
    expect(await pushNewActions(d, NOW)).toBe(0);
    expect(d.notifier.sent).toHaveLength(1);
  });

  it("a failed send is not marked notified, so it retries next sync", async () => {
    const d = deps([make("a", "needs_reply")]);
    const failing = {
      send: () => Promise.reject(new Error("push service down")),
    };
    await expect(pushNewActions({ ...d, notifier: failing }, NOW)).rejects.toThrow();
    expect(d.state.notifiedIds().has("a")).toBe(false);

    // Notifier recovers → the same email goes out.
    expect(await pushNewActions(d, NOW)).toBe(1);
  });
});

describe("sendDigestIfDue / sendDigestNow", () => {
  it("sends when due and marks the hour handled", async () => {
    const d = deps([make("a", "needs_reply")]);
    const digest = await sendDigestIfDue(d, NOW.getHours(), NOW);
    expect(digest?.tag).toBe("daily-digest");
    expect(d.notifier.sent).toHaveLength(1);

    // Same day, later tick: already handled.
    expect(await sendDigestIfDue(d, NOW.getHours(), NOW)).toBeNull();
    expect(d.notifier.sent).toHaveLength(1);
  });

  it("an empty morning marks the hour handled without sending", async () => {
    const d = deps([make("fyi", "fyi")]);
    expect(await sendDigestNow(d, NOW)).toBeNull();
    expect(d.notifier.sent).toHaveLength(0);
    expect(d.state.digestSentAt()).toBe(NOW.toISOString());
  });
});
