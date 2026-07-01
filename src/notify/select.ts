import type { ClassifiedEmail } from "../spine/types.js";
import { isActionRequired, isSnoozed } from "../spine/types.js";
import type { PushPayload } from "./types.js";

// ============================================================================
// Pure selection + formatting for T8. Two channels, per the locked decision
// "notifications are core, not polish":
//   - instant push: HIGH-confidence action items only (a wrong buzz erodes
//     trust fastest, so only the band we're sure of buzzes),
//   - daily digest: every open action item, so nothing relies on the user
//     opening the app.
// ============================================================================

// Emails that deserve an instant push right now: high-band action items that
// are visible (not snoozed) and haven't been pushed before.
export function selectPushable(
  emails: readonly ClassifiedEmail[],
  alreadyNotified: ReadonlySet<string>,
  now: Date = new Date(),
): ClassifiedEmail[] {
  return emails.filter(
    (e) =>
      isActionRequired(e.classification.actionClass) &&
      e.band === "high" &&
      !isSnoozed(e, now) &&
      !alreadyNotified.has(e.id),
  );
}

// One instant-push notification for one email.
export function pushPayloadFor(email: ClassifiedEmail): PushPayload {
  const kind = email.classification.actionClass === "needs_reply" ? "Reply" : "Action";
  return {
    title: `${kind}: ${email.subject}`,
    body: `${email.from.name} — ${email.classification.evidence}`,
    tag: email.id, // re-classification updates the same notification, no dupes
    url: "/",
  };
}

// How many subjects the digest body lists before "…and N more".
const DIGEST_PREVIEW = 3;

// The daily digest: every open (not snoozed) action item, soonest deadline
// first, then confidence. Returns null when there is nothing owed — we never
// send an empty "all clear" push.
export function buildDigest(
  emails: readonly ClassifiedEmail[],
  now: Date = new Date(),
): PushPayload | null {
  const open = emails
    .filter((e) => isActionRequired(e.classification.actionClass) && !isSnoozed(e, now))
    .sort(byUrgency);
  if (open.length === 0) return null;

  const lines = open
    .slice(0, DIGEST_PREVIEW)
    .map((e) => `• ${e.subject} — ${e.from.name}`);
  const more = open.length - DIGEST_PREVIEW;
  if (more > 0) lines.push(`…and ${more} more`);

  return {
    title: open.length === 1 ? "1 email needs action" : `${open.length} emails need action`,
    body: lines.join("\n"),
    tag: "daily-digest", // one digest notification at a time
    url: "/",
  };
}

// Soonest due date first (dated before undated), then higher confidence.
function byUrgency(a: ClassifiedEmail, b: ClassifiedEmail): number {
  const da = dueTime(a);
  const db = dueTime(b);
  if (da !== db) return da - db;
  return b.classification.confidence - a.classification.confidence;
}

function dueTime(e: ClassifiedEmail): number {
  const t = e.classification.dueDate ? Date.parse(e.classification.dueDate) : NaN;
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
}
