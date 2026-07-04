import type { RawMessage } from "./ingest/types.js";
import { makeEmailMeta } from "./spine/types.js";

// Test-only factory for a RawMessage with sensible defaults.
export function makeMessage(overrides: Partial<{
  id: string;
  name: string;
  email: string;
  subject: string;
  body: string;
  receivedAt: string;
  gmailLabelIds: string[];
  threadContext: Array<{ from: string; body: string }>;
}> = {}): RawMessage {
  return {
    meta: makeEmailMeta({
      id: overrides.id ?? "t-1",
      threadId: overrides.id ?? "t-1",
      from: { name: overrides.name ?? "Sender", email: overrides.email ?? "s@example.com" },
      subject: overrides.subject ?? "Subject",
      snippet: (overrides.body ?? "").slice(0, 120),
      receivedAt: overrides.receivedAt ?? "2026-06-28T09:00:00Z",
      gmailLabelIds: overrides.gmailLabelIds ?? [],
    }),
    body: overrides.body ?? "Body text.",
    threadContext: overrides.threadContext ?? [],
  };
}
