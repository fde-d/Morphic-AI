// The seam for Gmail write-back (T7), mirroring the GmailApi read port. The
// action layer depends only on this interface, so applyAction is unit-tested
// against a fake — no network, no credentials, and no risk of mutating a real
// mailbox in tests. Implementations: GoogleGmailWriter (real, threads.modify)
// and MockWriter (records calls).
export interface GmailWriter {
  // Add/remove labels on a whole thread. Thread-level so archiving a
  // conversation affects every message in it, matching how the queue reasons
  // about threads.
  modifyThread(threadId: string, add: readonly string[], remove: readonly string[]): Promise<void>;
}

// Records calls instead of hitting Gmail. Used by tests and by the offline/
// no-write-scope path so the app degrades to spine-only mutations safely.
export class MockWriter implements GmailWriter {
  readonly calls: Array<{ threadId: string; add: string[]; remove: string[] }> = [];

  // eslint-disable-next-line @typescript-eslint/require-await
  async modifyThread(threadId: string, add: readonly string[], remove: readonly string[]): Promise<void> {
    this.calls.push({ threadId, add: [...add], remove: [...remove] });
  }
}
