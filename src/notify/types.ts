import { z } from "zod";

// ============================================================================
// T8 notify — types + the Notifier port.
//
// Notifications carry only what the lock screen needs: subject, sender, and
// the evidence snippet already in the spine. The no-bodies invariant holds
// here too — nothing in a push payload can contain text the spine doesn't.
// ============================================================================

// What a single notification shows. `tag` collapses duplicates client-side;
// `url` is where the service worker sends a tap.
export interface PushPayload {
  title: string;
  body: string;
  tag: string;
  url: string;
}

// The seam for delivery, mirroring GmailWriter. Implementations:
// WebPushNotifier (real, Web Push over VAPID) and MockNotifier (records).
export interface Notifier {
  send(payload: PushPayload): Promise<void>;
}

// Records payloads instead of pushing. Used by tests and the keyless path so
// local dogfooding works without VAPID keys — same shape as MockWriter.
export class MockNotifier implements Notifier {
  readonly sent: PushPayload[] = [];

  // eslint-disable-next-line @typescript-eslint/require-await
  async send(payload: PushPayload): Promise<void> {
    this.sent.push(payload);
  }
}

// A browser push subscription exactly as PushSubscription.toJSON() hands it
// over. Validated at the API boundary; anything else is a 400.
export const PushSubscriptionJson = z.object({
  endpoint: z.string().url(),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});
export type PushSubscriptionJson = z.infer<typeof PushSubscriptionJson>;
