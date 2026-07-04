import { describe, expect, it } from "vitest";
import { Classification, toClassifiedEmail } from "../spine/types.js";
import type { ActionClass, ClassifiedEmail, GmailEmailFields } from "../spine/types.js";
import { buildInbox } from "./state.js";

function make(
  id: string,
  actionClass: ActionClass,
  opts: { confidence?: number; dueDate?: string | null } = {},
): ClassifiedEmail {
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
    confidence: opts.confidence ?? 0.6,
    evidence: id,
    dueDate: opts.dueDate ?? null,
    senderImportance: "normal",
  });
  return toClassifiedEmail(meta, classification);
}

describe("buildInbox", () => {
  it("puts needs_reply/needs_action in the queue, fyi/ignore in everything-else", () => {
    const { queue, everythingElse } = buildInbox([
      make("a", "needs_reply"),
      make("b", "needs_action"),
      make("c", "fyi"),
      make("d", "ignore"),
    ]);
    expect(queue.map((e) => e.id).sort()).toEqual(["a", "b"]);
    expect(everythingElse.map((e) => e.id).sort()).toEqual(["c", "d"]);
  });

  it("never drops an email — every input lands in exactly one bucket", () => {
    const input = [make("a", "needs_reply"), make("c", "fyi"), make("d", "ignore")];
    const { queue, everythingElse } = buildInbox(input);
    expect(queue.length + everythingElse.length).toBe(input.length);
  });

  it("orders the queue by soonest due date, undated last", () => {
    const { queue } = buildInbox([
      make("undated", "needs_action", { dueDate: null }),
      make("later", "needs_action", { dueDate: "2026-07-10T00:00:00Z" }),
      make("soon", "needs_action", { dueDate: "2026-07-02T00:00:00Z" }),
    ]);
    expect(queue.map((e) => e.id)).toEqual(["soon", "later", "undated"]);
  });

  it("breaks due-date ties by higher confidence first", () => {
    const { queue } = buildInbox([
      make("lo", "needs_reply", { confidence: 0.55, dueDate: null }),
      make("hi", "needs_reply", { confidence: 0.95, dueDate: null }),
    ]);
    expect(queue.map((e) => e.id)).toEqual(["hi", "lo"]);
  });
});
