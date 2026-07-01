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
