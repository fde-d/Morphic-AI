import type { SpineStore } from "../spine/store.js";
import type { NotifyState } from "./state.js";
import type { Notifier, PushPayload } from "./types.js";
import { buildDigest, pushPayloadFor, selectPushable } from "./select.js";
import { isDigestDue } from "./schedule.js";

// ============================================================================
// T8 orchestration: the two notify flows the server drives. Same shape as
// pipeline/sync — pure wiring here, behavior tested in select/schedule/state.
// ============================================================================

export interface NotifyDeps {
  store: SpineStore;
  state: NotifyState;
  notifier: Notifier;
}

// Instant channel: push every not-yet-notified high-confidence action item.
// Runs after each sync. Marks each email notified only after its send resolves,
// so a delivery failure retries on the next sync instead of going silent.
export async function pushNewActions(deps: NotifyDeps, now: Date = new Date()): Promise<number> {
  const candidates = selectPushable(deps.store.all(), deps.state.notifiedIds(), now);
  const delivered: string[] = [];
  for (const email of candidates) {
    await deps.notifier.send(pushPayloadFor(email));
    delivered.push(email.id);
  }
  deps.state.markNotified(delivered);
  return delivered.length;
}

// Daily channel: send the digest if this tick crossed the digest hour.
// Marks the hour handled even when there is nothing owed — an empty morning
// must not turn the first afternoon email into a surprise "daily" digest.
export async function sendDigestIfDue(
  deps: NotifyDeps,
  hour: number,
  now: Date = new Date(),
): Promise<PushPayload | null> {
  if (!isDigestDue(deps.state.digestSentAt(), now, hour)) return null;
  return sendDigestNow(deps, now);
}

// Force a digest right now (POST /api/digest — manual trigger + testing).
export async function sendDigestNow(
  deps: NotifyDeps,
  now: Date = new Date(),
): Promise<PushPayload | null> {
  const digest = buildDigest(deps.store.all(), now);
  deps.state.markDigestSent(now.toISOString());
  if (digest) await deps.notifier.send(digest);
  return digest;
}
