import type { Ingest, IngestBatch, RawMessage } from "./types.js";

// In-memory Ingest for development, tests, and the eval harness — stands in for
// real Gmail until OAuth credentials exist (design Issue 4: poll behind this
// interface). Returns messages received after the cursor (an ISO timestamp).
export class MockIngest implements Ingest {
  constructor(private readonly messages: RawMessage[]) {}

  // eslint-disable-next-line @typescript-eslint/require-await
  async poll(cursor?: string): Promise<IngestBatch> {
    const since = cursor ? Date.parse(cursor) : 0;
    const fresh = this.messages
      .filter((m) => Date.parse(m.meta.receivedAt) > since)
      .sort((a, b) => Date.parse(a.meta.receivedAt) - Date.parse(b.meta.receivedAt));

    const newest = fresh.at(-1)?.meta.receivedAt ?? cursor ?? new Date(0).toISOString();
    return { messages: fresh, cursor: newest };
  }
}
