import type { NotifyState } from "./state.js";
import type { Notifier, PushPayload, PushSubscriptionJson } from "./types.js";

// The slice of web-push's sendNotification we depend on, injectable so tests
// run without VAPID keys or a network (mirrors the GmailWriter seam).
export type SendFn = (sub: PushSubscriptionJson, body: string) => Promise<unknown>;

// Web-push errors carry the push service's HTTP status.
interface PushServiceError {
  statusCode?: number;
}

// Fans one payload out to every stored subscription. A dead subscription
// (404/410 from the push service) is pruned so we stop paying for it; any
// other delivery failure is logged and swallowed — a flaky push service must
// never fail the sync that triggered the notification.
export class WebPushNotifier implements Notifier {
  constructor(
    private readonly state: NotifyState,
    private readonly sendFn: SendFn,
  ) {}

  async send(payload: PushPayload): Promise<void> {
    const body = JSON.stringify(payload);
    await Promise.all(
      this.state.subscriptions().map(async (sub) => {
        try {
          await this.sendFn(sub, body);
        } catch (err) {
          const status = (err as PushServiceError).statusCode;
          if (status === 404 || status === 410) {
            this.state.removeSubscription(sub.endpoint);
          } else {
            console.error(`push to ${new URL(sub.endpoint).host} failed:`, err);
          }
        }
      }),
    );
  }
}
