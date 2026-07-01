import type { Ingest, IngestBatch, RawMessage } from "../types.js";
import type { GmailApi, MessageRef } from "./port.js";
import { GmailHistoryGapError } from "./errors.js";
import { toRawMessage } from "./map.js";
import { withRetry, type RetryOptions } from "./backoff.js";

// ============================================================================
// The real Ingest (design T1), behind the same interface as MockIngest. It owns
// the Gmail sync strategy; it does NOT own the Google SDK — that lives behind
// GmailApi, so this logic is fully unit-tested against a fake.
//
// Sync strategy (design Issue 4 + failure modes):
//   - no cursor  → FULL SYNC: read the inbox's first page, seed the cursor from
//                  the current historyId.
//   - cursor     → INCREMENTAL: history.list(cursor) for newly added messages.
//   - history gap (cursor too old, 404) → fall back to a full sync.
// Every Gmail call is wrapped in exponential backoff (429/5xx). Auth loss
// (GmailAuthError) propagates so the caller can prompt a reconnect.
// ============================================================================

export class GmailIngest implements Ingest {
  constructor(
    private readonly api: GmailApi,
    private readonly retry: RetryOptions = {},
  ) {}

  async poll(cursor?: string): Promise<IngestBatch> {
    if (!cursor) return this.fullSync();
    try {
      return await this.incremental(cursor);
    } catch (err) {
      if (err instanceof GmailHistoryGapError) return this.fullSync();
      throw err;
    }
  }

  // Read the most recent inbox page and pin the cursor to the mailbox's current
  // historyId, so the next poll only asks for what changed after this sync.
  private async fullSync(): Promise<IngestBatch> {
    const profile = await this.call(() => this.api.getProfile());
    const page = await this.call(() => this.api.listInboxMessageIds());
    const messages = await this.fetch(page.refs);
    return { messages, cursor: profile.historyId };
  }

  private async incremental(cursor: string): Promise<IngestBatch> {
    const history = await this.call(() => this.api.listHistory(cursor));
    const messages = await this.fetch(history.addedRefs);
    return { messages, cursor: history.historyId };
  }

  // Fetch + map each referenced message with its thread (for thread-level
  // classification). De-duplicates refs — history.list can report the same
  // message more than once.
  private async fetch(refs: MessageRef[]): Promise<RawMessage[]> {
    const seen = new Set<string>();
    const out: RawMessage[] = [];
    for (const ref of refs) {
      if (seen.has(ref.id)) continue;
      seen.add(ref.id);
      const message = await this.call(() => this.api.getMessage(ref.id));
      const thread = await this.call(() => this.api.getThread(ref.threadId));
      out.push(toRawMessage(message, thread));
    }
    return out;
  }

  private call<T>(fn: () => Promise<T>): Promise<T> {
    return withRetry(fn, this.retry);
  }
}
