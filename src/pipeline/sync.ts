import { toClassifiedEmail } from "../spine/types.js";
import type { Classifier } from "../classify/types.js";
import type { Ingest } from "../ingest/types.js";
import type { SpineStore } from "../spine/store.js";

// ============================================================================
// One sync cycle: pull new mail from the Ingest, classify it, fold it into the
// spine store, and advance the cursor. This is the whole product loop wired end
// to end — everything upstream (Gmail, Claude) and downstream (the store the PWA
// reads) meets here. Pure orchestration; the interesting behavior of each part
// is tested in its own module.
// ============================================================================

export interface SyncDeps {
  ingest: Ingest;
  classifier: Classifier;
  store: SpineStore;
  // Max emails classified in parallel (LLM calls). Keep modest to respect rate
  // limits and cost; 0/undefined defaults to 4.
  concurrency?: number;
}

export interface SyncResult {
  fetched: number;
  added: number;
}

export type SyncState = "idle" | "running" | "succeeded" | "failed";
export type SyncReason = "manual" | "connect" | "reconcile";

export interface SyncReconcileResult {
  checked: number;
  removed: number;
}

export interface SyncStatus {
  state: SyncState;
  runId: number | null;
  reason: SyncReason | null;
  startedAt: string | null;
  finishedAt: string | null;
  fetched: number;
  added: number;
  total: number;
  error: string | null;
  lastSyncedAt: string | null;
  reconcile: SyncReconcileResult | null;
}

export interface SyncRunResult extends SyncResult {
  runId: number;
  reason: SyncReason;
  startedAt: string;
  finishedAt: string;
  total: number;
  joined: false;
  reconcile: SyncReconcileResult | null;
}

export interface SyncStart {
  joined: boolean;
  status: SyncStatus;
  result: Promise<SyncRunResult>;
}

export interface SyncWorker {
  start(reason?: SyncReason): SyncStart;
  status(): SyncStatus;
}

export interface SyncWorkerOptions {
  now?: () => Date;
  runSync?: (deps: SyncDeps) => Promise<SyncResult>;
  reconcile?: () => Promise<SyncReconcileResult | void>;
}

export async function syncOnce(deps: SyncDeps): Promise<SyncResult> {
  const { ingest, classifier, store } = deps;

  const batch = await ingest.poll(store.cursor());
  const classified = await mapLimit(batch.messages, deps.concurrency || 4, async (msg) => {
    const classification = await classifier.classify(msg);
    return toClassifiedEmail(msg.meta, classification);
  });

  const { added } = store.upsert(classified);
  store.setCursor(batch.cursor);
  store.markSynced();
  return { fetched: batch.messages.length, added };
}

export function createSyncWorker(deps: SyncDeps, options: SyncWorkerOptions = {}): SyncWorker {
  const now = options.now ?? (() => new Date());
  const runSync = options.runSync ?? syncOnce;
  let nextRunId = 0;
  let inFlight: Promise<SyncRunResult> | null = null;
  let queuedReconcile: Promise<SyncRunResult> | null = null;
  let status = idleStatus(deps);

  const snapshot = (): SyncStatus => copyStatus(status);

  const startRun = (reason: SyncReason): SyncStart => {
    const runId = nextRunId + 1;
    nextRunId = runId;
    const startedAt = now().toISOString();
    status = {
      state: "running",
      runId,
      reason,
      startedAt,
      finishedAt: null,
      fetched: 0,
      added: 0,
      total: deps.store.all().length,
      error: null,
      lastSyncedAt: deps.store.syncedAt() ?? null,
      reconcile: null,
    };

    inFlight = (async () => {
      try {
        const sync = await runSync(deps);
        const reconcile =
          reason === "reconcile" && options.reconcile ? (await options.reconcile()) ?? null : null;
        const finishedAt = now().toISOString();
        const total = deps.store.all().length;
        const result: SyncRunResult = {
          ...sync,
          runId,
          reason,
          startedAt,
          finishedAt,
          total,
          joined: false,
          reconcile,
        };
        status = {
          state: "succeeded",
          runId,
          reason,
          startedAt,
          finishedAt,
          fetched: sync.fetched,
          added: sync.added,
          total,
          error: null,
          lastSyncedAt: deps.store.syncedAt() ?? null,
          reconcile,
        };
        return result;
      } catch (err) {
        const finishedAt = now().toISOString();
        status = {
          state: "failed",
          runId,
          reason,
          startedAt,
          finishedAt,
          fetched: 0,
          added: 0,
          total: deps.store.all().length,
          error: errorMessage(err),
          lastSyncedAt: deps.store.syncedAt() ?? null,
          reconcile: null,
        };
        throw err;
      } finally {
        inFlight = null;
      }
    })();

    return { joined: false, status: snapshot(), result: inFlight };
  };

  return {
    status: snapshot,
    start(reason: SyncReason = "manual"): SyncStart {
      if (inFlight) {
        if (reason === "reconcile" && status.reason !== "reconcile") {
          queuedReconcile ??= inFlight
            .catch(() => undefined)
            .then(() => startRun("reconcile").result)
            .finally(() => {
              queuedReconcile = null;
            });
          return { joined: true, status: snapshot(), result: queuedReconcile };
        }
        return { joined: true, status: snapshot(), result: inFlight };
      }

      return startRun(reason);
    },
  };
}

export function schedulePeriodicReconcile(
  worker: SyncWorker,
  options: { intervalMs: number; onError?: (err: unknown) => void },
): ReturnType<typeof setInterval> {
  const timer = setInterval(() => {
    void worker.start("reconcile").result.catch((err) => {
      options.onError?.(err);
    });
  }, options.intervalMs);

  if (typeof timer === "object" && timer && "unref" in timer && typeof timer.unref === "function") {
    timer.unref();
  }

  return timer;
}

function idleStatus(deps: SyncDeps): SyncStatus {
  return {
    state: "idle",
    runId: null,
    reason: null,
    startedAt: null,
    finishedAt: null,
    fetched: 0,
    added: 0,
    total: deps.store.all().length,
    error: null,
    lastSyncedAt: deps.store.syncedAt() ?? null,
    reconcile: null,
  };
}

function copyStatus(status: SyncStatus): SyncStatus {
  return { ...status, reconcile: status.reconcile ? { ...status.reconcile } : null };
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

// Run an async mapper over items with at most `limit` in flight, preserving
// input order in the results.
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workerCount = Math.max(1, Math.min(limit, items.length));

  const worker = async (): Promise<void> => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i] as T, i);
    }
  };

  await Promise.all(Array.from({ length: workerCount }, worker));
  return results;
}
