// Offline Gmail-shaped regression seam. The direct Google writer was removed;
// this interface and MockWriter exist only to test action reconciliation without
// network access or credentials. Future live writes must run through Composio.
export interface GmailWriter {
  // Add/remove labels on a whole thread. Thread-level so archiving a
  // conversation affects every message in it, matching how the queue reasons
  // about threads.
  modifyThread(threadId: string, add: readonly string[], remove: readonly string[]): Promise<void>;
}

// Records calls instead of hitting Gmail. Used only by offline tests.
export class MockWriter implements GmailWriter {
  readonly calls: Array<{ threadId: string; add: string[]; remove: string[] }> = [];

  // eslint-disable-next-line @typescript-eslint/require-await
  async modifyThread(threadId: string, add: readonly string[], remove: readonly string[]): Promise<void> {
    this.calls.push({ threadId, add: [...add], remove: [...remove] });
  }
}
