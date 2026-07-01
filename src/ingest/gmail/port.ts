// ============================================================================
// The seam between GmailIngest and the Google SDK. GmailIngest depends only on
// this port, so all of its logic (incremental sync, history-gap resync, message
// mapping, backoff) is unit-tested against a fake — no network, no credentials
// (mirrors the MockIngest/real-Gmail split in ingest/types).
//
// Shapes below are the minimal subset of the Gmail REST API we consume, not the
// full SDK types. The real adapter (google-api.ts) translates SDK responses into
// these; the fake in tests returns them directly.
// ============================================================================

export interface MessageRef {
  id: string;
  threadId: string;
}

export interface GmailHeader {
  name: string;
  value: string;
}

// A MIME node. Body text lives in `body.data` (base64url); multipart messages
// nest their parts. We only ever read text/plain.
export interface GmailPart {
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: { data?: string; size?: number };
  parts?: GmailPart[];
}

export interface GmailMessage {
  id: string;
  threadId: string;
  historyId?: string;
  // Epoch milliseconds, as a string (Gmail's `internalDate`).
  internalDate?: string;
  labelIds?: string[];
  // Gmail's own short preview line; our fallback when no text/plain part exists.
  snippet?: string;
  payload?: GmailPart;
}

export interface GmailThread {
  id: string;
  historyId?: string;
  messages?: GmailMessage[];
}

export interface Profile {
  emailAddress: string;
  historyId: string;
}

export interface MessageIdPage {
  refs: MessageRef[];
  nextPageToken?: string;
}

export interface HistoryResult {
  // Messages added to the mailbox since the start historyId.
  addedRefs: MessageRef[];
  // The mailbox's current historyId — the next cursor.
  historyId: string;
}

// Every method may throw GmailAuthError (401) or GmailRateLimitError (429/5xx).
// `listHistory` additionally throws GmailHistoryGapError (404) when the start
// historyId has expired.
export interface GmailApi {
  getProfile(): Promise<Profile>;
  listInboxMessageIds(pageToken?: string): Promise<MessageIdPage>;
  listHistory(startHistoryId: string): Promise<HistoryResult>;
  getMessage(id: string): Promise<GmailMessage>;
  getThread(threadId: string): Promise<GmailThread>;
}
