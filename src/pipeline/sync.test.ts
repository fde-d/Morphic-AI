import { describe, expect, it, vi } from "vitest";
import { createSyncWorker, mapLimit, schedulePeriodicReconcile, syncOnce } from "./sync.js";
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

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function clock(...iso: string[]): () => Date {
  const times = [...iso];
  return () => new Date(times.shift() ?? iso.at(-1) ?? "2026-07-01T00:00:00.000Z");
}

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

describe("createSyncWorker", () => {
  it("joins an in-flight run instead of polling twice and exposes progress status", async () => {
    const store = new InMemorySpineStore();
    const gate = deferred<IngestBatch>();
    const ingest: Ingest = {
      poll: vi.fn(async () => gate.promise),
    };
    const worker = createSyncWorker(
      { ingest, classifier, store },
      { now: clock("2026-07-03T10:00:00.000Z", "2026-07-03T10:00:05.000Z") },
    );

    const first = worker.start("manual");
    const second = worker.start("manual");

    expect(first.joined).toBe(false);
    expect(second.joined).toBe(true);
    expect(ingest.poll).toHaveBeenCalledTimes(1);
    expect(worker.status()).toMatchObject({
      state: "running",
      reason: "manual",
      startedAt: "2026-07-03T10:00:00.000Z",
      finishedAt: null,
      error: null,
    });

    gate.resolve({ messages: [raw("a")], cursor: "200" });
    const [a, b] = await Promise.all([first.result, second.result]);

    expect(a).toBe(b);
    expect(a).toMatchObject({ fetched: 1, added: 1, total: 1, joined: false });
    expect(worker.status()).toMatchObject({
      state: "succeeded",
      fetched: 1,
      added: 1,
      total: 1,
      error: null,
      lastSyncedAt: store.syncedAt(),
      startedAt: "2026-07-03T10:00:00.000Z",
      finishedAt: "2026-07-03T10:00:05.000Z",
    });
  });

  it("records failure status and allows a later run to restart", async () => {
    const store = new InMemorySpineStore();
    let attempts = 0;
    const ingest: Ingest = {
      async poll(): Promise<IngestBatch> {
        attempts += 1;
        if (attempts === 1) throw new Error("mailbox unavailable");
        return { messages: [raw("b")], cursor: "300" };
      },
    };
    const worker = createSyncWorker({ ingest, classifier, store });

    await expect(worker.start("manual").result).rejects.toThrow("mailbox unavailable");

    expect(worker.status()).toMatchObject({
      state: "failed",
      error: "mailbox unavailable",
      fetched: 0,
      added: 0,
      total: 0,
    });

    const result = await worker.start("manual").result;

    expect(result).toMatchObject({ fetched: 1, added: 1, total: 1 });
    expect(worker.status()).toMatchObject({
      state: "succeeded",
      error: null,
      fetched: 1,
      added: 1,
      total: 1,
    });
    expect(attempts).toBe(2);
  });

  it("starts idle from the persisted store state after a process restart", () => {
    const store = new InMemorySpineStore();
    store.markSynced("2026-07-03T09:00:00.000Z");

    const worker = createSyncWorker({
      ingest: new FakeIngest({ messages: [], cursor: "100" }),
      classifier,
      store,
    });

    expect(worker.status()).toMatchObject({
      state: "idle",
      runId: null,
      total: 0,
      lastSyncedAt: "2026-07-03T09:00:00.000Z",
    });
  });

  it("runs the full-pull reconcile hook only for reconcile runs", async () => {
    const store = new InMemorySpineStore();
    const ingest = new FakeIngest({ messages: [], cursor: "400" });
    const reconcile = vi.fn(async () => ({ checked: 7, removed: 2 }));
    const worker = createSyncWorker({ ingest, classifier, store }, { reconcile });

    await worker.start("manual").result;
    expect(reconcile).not.toHaveBeenCalled();

    const result = await worker.start("reconcile").result;

    expect(reconcile).toHaveBeenCalledTimes(1);
    expect(result.reconcile).toEqual({ checked: 7, removed: 2 });
    expect(worker.status()).toMatchObject({
      state: "succeeded",
      reconcile: { checked: 7, removed: 2 },
    });
  });

  it("queues a reconcile requested while another sync run is in flight", async () => {
    const store = new InMemorySpineStore();
    const firstRun = deferred<{ fetched: number; added: number }>();
    const runSync = vi
      .fn()
      .mockImplementationOnce(async () => firstRun.promise)
      .mockResolvedValue({ fetched: 0, added: 0 });
    const reconcile = vi.fn(async () => ({ checked: 4, removed: 1 }));
    const worker = createSyncWorker(
      {
        ingest: new FakeIngest({ messages: [], cursor: "500" }),
        classifier,
        store,
      },
      {
        runSync,
        reconcile,
        now: clock(
          "2026-07-03T10:00:00.000Z",
          "2026-07-03T10:00:05.000Z",
          "2026-07-03T10:00:06.000Z",
          "2026-07-03T10:00:08.000Z",
        ),
      },
    );

    const manual = worker.start("manual");
    const queued = worker.start("reconcile");

    expect(queued.joined).toBe(true);
    expect(runSync).toHaveBeenCalledTimes(1);
    expect(reconcile).not.toHaveBeenCalled();

    firstRun.resolve({ fetched: 1, added: 0 });

    await expect(manual.result).resolves.toMatchObject({ reason: "manual" });
    await expect(queued.result).resolves.toMatchObject({
      reason: "reconcile",
      reconcile: { checked: 4, removed: 1 },
    });
    expect(runSync).toHaveBeenCalledTimes(2);
    expect(reconcile).toHaveBeenCalledTimes(1);
  });

  it("schedules periodic reconcile runs through the worker seam", () => {
    vi.useFakeTimers();
    try {
      const worker = createSyncWorker({
        ingest: new FakeIngest({ messages: [], cursor: "500" }),
        classifier,
        store: new InMemorySpineStore(),
      });
      const start = vi.spyOn(worker, "start");

      const timer = schedulePeriodicReconcile(worker, { intervalMs: 60_000 });
      vi.advanceTimersByTime(60_000);

      expect(start).toHaveBeenCalledWith("reconcile");
      clearInterval(timer);
    } finally {
      vi.useRealTimers();
    }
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
