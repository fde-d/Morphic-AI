import { describe, expect, it, vi } from "vitest";
import { InMemoryNotifyState } from "./state.js";
import { WebPushNotifier } from "./web-push-notifier.js";
import type { PushPayload, PushSubscriptionJson } from "./types.js";

const PAYLOAD: PushPayload = { title: "t", body: "b", tag: "x", url: "/" };

function sub(endpoint: string): PushSubscriptionJson {
  return { endpoint, keys: { p256dh: "p", auth: "a" } };
}

function gone(statusCode: number): Error & { statusCode: number } {
  return Object.assign(new Error("gone"), { statusCode });
}

describe("WebPushNotifier", () => {
  it("sends the payload to every subscription", async () => {
    const state = new InMemoryNotifyState();
    state.addSubscription(sub("https://push/1"));
    state.addSubscription(sub("https://push/2"));
    const sendFn = vi.fn().mockResolvedValue(undefined);

    await new WebPushNotifier(state, sendFn).send(PAYLOAD);

    expect(sendFn).toHaveBeenCalledTimes(2);
    expect(sendFn).toHaveBeenCalledWith(sub("https://push/1"), JSON.stringify(PAYLOAD));
  });

  it("prunes a subscription the push service reports gone (410)", async () => {
    const state = new InMemoryNotifyState();
    state.addSubscription(sub("https://push/dead"));
    state.addSubscription(sub("https://push/alive"));
    const sendFn = vi.fn((s: PushSubscriptionJson) =>
      s.endpoint.includes("dead") ? Promise.reject(gone(410)) : Promise.resolve(undefined),
    );

    await new WebPushNotifier(state, sendFn).send(PAYLOAD);

    expect(state.subscriptions().map((s) => s.endpoint)).toEqual(["https://push/alive"]);
  });

  it("swallows transient failures — one flaky endpoint can't break the send", async () => {
    const state = new InMemoryNotifyState();
    state.addSubscription(sub("https://push/flaky"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const sendFn = vi.fn().mockRejectedValue(gone(500));

    await expect(new WebPushNotifier(state, sendFn).send(PAYLOAD)).resolves.toBeUndefined();
    expect(state.subscriptions()).toHaveLength(1); // 500 is transient, keep it
    spy.mockRestore();
  });
});
