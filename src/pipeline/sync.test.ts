import { describe, expect, it, vi } from "vitest";
import { mapLimit, syncOnce } from "./sync.js";
import { InMemorySpineStore } from "../spine/store.js";
import { Classification, makeEmailMeta } from "../spine/types.js";
import type { Classifier } from "../classify/types.js";
import type { Ingest, IngestBatch, RawMessage } from "../ingest/types.js";

function raw(id: string): RawMessage {
  return {
    meta: makeEmailMeta({
      id,
      threadId: `t-${id}`,
      from: { name: id, email: `${id}@x.com` },
      subject: `subject ${id}`,
      snippet: "…",
      receivedAt: "2026-07-01T00:00:00Z",
      gmailLabelIds: [],
    }),
    body: `body ${id}`,
    threadContext: [],
  };
}

class FakeIngest implements Ingest {
  seenCursor: string | undefined = "unset";
  constructor(private readonly batch: IngestBatch) {}
  async poll(cursor?: string): Promise<IngestBatch> {
    this.seenCursor = cursor;
    return this.batch;
  }
}

const classifier: Classifier = {
  async classify(msg: RawMessage): Promise<Classification> {
    return Classification.parse({
      actionClass: "needs_reply",
      actionType: "reply",
      confidence: 0.8,
      evidence: msg.meta.subject,
      dueDate: null,
      senderImportance: "normal",
    });
  },
};

describe("syncOnce", () => {
  it("polls with the stored cursor, classifies, stores, and advances the cursor", async () => {
    const store = new InMemorySpineStore();
    store.setCursor("100");
    const ingest = new FakeIngest({ messages: [raw("a"), raw("b")], cursor: "200" });

    const result = await syncOnce({ ingest, classifier, store });

    expect(ingest.seenCursor).toBe("100");
    expect(result).toEqual({ fetched: 2, added: 2 });
    expect(store.all()).toHaveLength(2);
    expect(store.all()[0]?.classification.actionClass).toBe("needs_reply");
    expect(store.cursor()).toBe("200");
    expect(store.syncedAt()).toBeDefined();
  });

  it("dedupes across syncs — re-fetched messages don't double-count", async () => {
    const store = new InMemorySpineStore();
    const ingest = new FakeIngest({ messages: [raw("a"), raw("b")], cursor: "x" });
    await syncOnce({ ingest, classifier, store });
    const second = await syncOnce({ ingest, classifier, store });
    expect(second.added).toBe(0);
    expect(store.all()).toHaveLength(2);
  });
});

describe("mapLimit", () => {
  it("preserves order and maps every item", async () => {
    const out = await mapLimit([1, 2, 3, 4], 2, async (n) => n * 10);
    expect(out).toEqual([10, 20, 30, 40]);
  });

  it("never exceeds the concurrency limit", async () => {
    let inFlight = 0;
    let peak = 0;
    const fn = vi.fn(async () => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight -= 1;
    });
    await mapLimit([1, 2, 3, 4, 5, 6], 2, fn);
    expect(peak).toBeLessThanOrEqual(2);
    expect(fn).toHaveBeenCalledTimes(6);
  });
});
