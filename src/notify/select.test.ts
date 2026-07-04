import { describe, expect, it } from "vitest";
import { Classification, toClassifiedEmail } from "../spine/types.js";
import type { ActionClass, ClassifiedEmail, GmailEmailFields } from "../spine/types.js";
import { buildDigest, pushPayloadFor, selectPushable } from "./select.js";

const NOW = new Date("2026-07-01T12:00:00Z");

function make(
  id: string,
  actionClass: ActionClass,
  opts: { confidence?: number; dueDate?: string | null; snoozedUntil?: string } = {},
): ClassifiedEmail {
  const meta: GmailEmailFields = {
    id,
    threadId: `t-${id}`,
    from: { name: `From ${id}`, email: `${id}@example.com` },
    subject: `Subject ${id}`,
    snippet: id,
    receivedAt: "2026-07-01T00:00:00Z",
    gmailLabelIds: [],
  };
  const classification = Classification.parse({
    actionClass,
    actionType: null,
    confidence: opts.confidence ?? 0.9,
    evidence: `evidence ${id}`,
    dueDate: opts.dueDate ?? null,
    senderImportance: "normal",
  });
  const email = toClassifiedEmail(meta, classification);
  return opts.snoozedUntil ? { ...email, snoozedUntil: opts.snoozedUntil } : email;
}

describe("selectPushable", () => {
  it("picks only high-band action items", () => {
    const picked = selectPushable(
      [
        make("high-reply", "needs_reply", { confidence: 0.9 }),
        make("high-action", "needs_action", { confidence: 0.85 }),
        make("medium", "needs_reply", { confidence: 0.7 }), // borderline stays quiet
        make("fyi", "fyi", { confidence: 0.99 }), // confident, but not an action
        make("ignore", "ignore", { confidence: 0.99 }),
      ],
      new Set(),
      NOW,
    );
    expect(picked.map((e) => e.id).sort()).toEqual(["high-action", "high-reply"]);
  });

  it("skips already-notified emails so re-syncs never re-buzz", () => {
    const picked = selectPushable(
      [make("a", "needs_reply"), make("b", "needs_reply")],
      new Set(["a"]),
      NOW,
    );
    expect(picked.map((e) => e.id)).toEqual(["b"]);
  });

  it("skips snoozed emails while the snooze is live", () => {
    const picked = selectPushable(
      [
        make("sleeping", "needs_reply", { snoozedUntil: "2026-07-02T00:00:00Z" }),
        make("woke", "needs_reply", { snoozedUntil: "2026-06-30T00:00:00Z" }),
      ],
      new Set(),
      NOW,
    );
    expect(picked.map((e) => e.id)).toEqual(["woke"]);
  });
});

describe("pushPayloadFor", () => {
  it("shows the ask, the sender, and the evidence — never a body", () => {
    const p = pushPayloadFor(make("a", "needs_reply"));
    expect(p.title).toBe("Reply: Subject a");
    expect(p.body).toBe("From a — evidence a");
    expect(p.tag).toBe("a");
  });

  it("labels non-reply actions as Action", () => {
    expect(pushPayloadFor(make("a", "needs_action")).title).toBe("Action: Subject a");
  });
});

describe("buildDigest", () => {
  it("returns null when nothing is owed — no empty digests", () => {
    expect(buildDigest([make("fyi", "fyi"), make("ignore", "ignore")], NOW)).toBeNull();
    expect(buildDigest([], NOW)).toBeNull();
  });

  it("counts every open action item and lists the top three", () => {
    const digest = buildDigest(
      [
        make("a", "needs_reply"),
        make("b", "needs_action"),
        make("c", "needs_reply"),
        make("d", "needs_reply"),
        make("fyi", "fyi"),
      ],
      NOW,
    );
    expect(digest?.title).toBe("4 emails need action");
    expect(digest?.body.split("\n")).toHaveLength(4); // 3 previews + "…and 1 more"
    expect(digest?.body).toContain("…and 1 more");
  });

  it("uses singular phrasing for a single item", () => {
    expect(buildDigest([make("a", "needs_reply")], NOW)?.title).toBe("1 email needs action");
  });

  it("orders by due date first (dated before undated), then confidence", () => {
    const digest = buildDigest(
      [
        make("later", "needs_reply", { dueDate: "2026-07-09", confidence: 0.99 }),
        make("soon", "needs_reply", { dueDate: "2026-07-02", confidence: 0.6 }),
        make("undated", "needs_reply", { confidence: 0.95 }),
      ],
      NOW,
    );
    const lines = digest?.body.split("\n") ?? [];
    expect(lines[0]).toContain("Subject soon");
    expect(lines[1]).toContain("Subject later");
    expect(lines[2]).toContain("Subject undated");
  });

  it("excludes snoozed items but includes medium/low-confidence ones", () => {
    const digest = buildDigest(
      [
        make("snoozed", "needs_reply", { snoozedUntil: "2026-07-02T00:00:00Z" }),
        make("medium", "needs_reply", { confidence: 0.6 }),
      ],
      NOW,
    );
    expect(digest?.title).toBe("1 email needs action");
    expect(digest?.body).toContain("Subject medium");
  });
});
