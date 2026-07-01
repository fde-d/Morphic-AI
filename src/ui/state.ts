import type { ClassifiedEmail } from "../spine/types.js";
import { isActionRequired } from "../spine/types.js";

// ============================================================================
// The view model behind the two screens: the action queue and the "Everything
// else" escape hatch. Pure — takes classified emails, returns ordered buckets.
// No hard hiding: every email lands in exactly one bucket, nothing is dropped
// (design T1 safety fallback).
// ============================================================================

export interface Inbox {
  // Emails the user owes a reply/action on, ordered for the queue.
  queue: ClassifiedEmail[];
  // FYI/ignore — one tap away, never surfaced by default.
  everythingElse: ClassifiedEmail[];
}

// Split classified emails into the queue vs the escape hatch, and order the
// queue: soonest deadline first (undated last), then highest confidence. This
// puts the "due today" prof email above a vague low-confidence maybe.
export function buildInbox(emails: readonly ClassifiedEmail[]): Inbox {
  const queue: ClassifiedEmail[] = [];
  const everythingElse: ClassifiedEmail[] = [];

  for (const email of emails) {
    if (isActionRequired(email.classification.actionClass)) queue.push(email);
    else everythingElse.push(email);
  }

  queue.sort(compareForQueue);
  return { queue, everythingElse };
}

function compareForQueue(a: ClassifiedEmail, b: ClassifiedEmail): number {
  const da = dueOrder(a.classification.dueDate);
  const db = dueOrder(b.classification.dueDate);
  if (da !== db) return da - db;
  // Same due bucket → more confident first.
  return b.classification.confidence - a.classification.confidence;
}

// Undated emails sort after every dated one; invalid dates are treated as undated.
function dueOrder(dueISO: string | null): number {
  if (!dueISO) return Number.POSITIVE_INFINITY;
  const t = Date.parse(dueISO);
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
}
