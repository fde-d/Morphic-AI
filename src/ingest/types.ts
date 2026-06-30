import type { EmailMeta } from "../spine/types.js";

// ============================================================================
// Ingest — the seam between "where mail comes from" and everything downstream.
//
// Decision (design doc, Issue 4): v1 POLLS Gmail behind this interface; we swap
// to Gmail watch + Pub/Sub push later without touching the classifier/spine.
// Mock and real Gmail both implement `Ingest`, so the eval harness and the
// classifier are developed before any Google credentials exist.
// ============================================================================

// A message as it arrives — carries the body TRANSIENTLY for classification.
// The body is read by the classifier and then dropped; only metadata + the
// evidence snippet persist into the spine (see spine/types).
export interface RawMessage {
  meta: EmailMeta;
  // Plain-text body, transient. Present at classification time, never stored.
  body: string;
  // Prior messages in the thread (subjects + bodies), oldest first. Thread-level
  // classification (design / codex): the action depends on whether the user
  // already replied, quoted context, etc. Empty for single-message threads.
  threadContext: Array<{ from: string; body: string }>;
}

export interface IngestBatch {
  messages: RawMessage[];
  // Opaque resume token. For polling this is Gmail's historyId / a timestamp;
  // for push it is the last processed historyId. Callers persist it and pass it
  // back next poll.
  cursor: string;
}

export interface Ingest {
  // Return messages newer than `cursor` (or a first page if undefined), plus the
  // new cursor. Implementations MUST be resumable and MUST surface auth/rate
  // errors rather than returning silently empty (design failure modes 3 + 6).
  poll(cursor?: string): Promise<IngestBatch>;
}
